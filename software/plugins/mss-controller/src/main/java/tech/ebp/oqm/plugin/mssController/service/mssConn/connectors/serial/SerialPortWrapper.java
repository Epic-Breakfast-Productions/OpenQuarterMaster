package tech.ebp.oqm.plugin.mssController.service.mssConn.connectors.serial;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fazecast.jSerialComm.SerialPort;
import com.fazecast.jSerialComm.SerialPortDataListener;
import com.fazecast.jSerialComm.SerialPortEvent;
import com.fazecast.jSerialComm.SerialPortInvalidPortException;
import io.vertx.mutiny.core.eventbus.EventBus;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.plugin.mssController.model.exception.module.ModuleDataReceiveFailedException;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialModuleLockRequiredException;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialPortClosedException;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialPortSetupFailedException;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.command.response.CommandResponse;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.message.Message;
import tech.ebp.oqm.plugin.mssController.model.utils.ReceivedMessage;
import tech.ebp.oqm.plugin.mssController.service.mssConn.MssConnectionService;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Thread-safe wrapper around a serial port for JSON communication with an MSS module.
 * <p>
 * We use a separate thread to read data from the serial device. This is opposed to using the available
 * `SerialPort.LISTENING_EVENT_DATA_RECEIVED`, which seemed to have issues in reliability and proper full
 * object reads.
 * <p>
 * Need to set the module serial id after initialization for this connector to properly send messages received from
 * the device. Command responses work either way.
 */
@Getter(AccessLevel.PRIVATE)
@Slf4j
public class SerialPortWrapper implements AutoCloseable {

	/**
	 * The module serial id used to send received messages.
	 */
	@Setter
	@Getter
	private String moduleSerialId = null;
	/**
	 * The path of the serial port this instance connects to.
	 */
	@Getter
	private final Path portPath;
	/**
	 * Lock to synchronize communications with the serial device
	 */
	private final ReentrantLock lock = new ReentrantLock();
	/**
	 * Mapper to assist in json wrangling
	 */
	private final ObjectMapper objectMapper;
	/**
	 * How long to wait between sending commands, to not overload the serial device.
	 */
	private final Duration commSpacing;
	/**
	 * How long to wait for a command response.
	 */
	private final Duration commandResponseTimeout;
	/**
	 * Timeout for reads
	 */
	private final Duration readTimeout;
	/**
	 * The serial port interface
	 */
	private final SerialPort port;
	/**
	 * The thread to use to read data from the serial device
	 */
	private final Thread readingThread;
	private final AtomicBoolean doRead = new AtomicBoolean(true);

	/**
	 * A marker used to specify that no comms should take place before the specified time.
	 */
	private Instant noCommBefore = null;

	/**
	 * Used by the read thread to send received messages to the handler.
	 */
	@Getter
	private final EventBus eventBus;

	/**
	 * The current response received from sending a command.
	 */
	private CommandResponse returnedResponse = null;


	/**
	 * Opens the port and configures timeouts.
	 */
	public SerialPortWrapper(
		ObjectMapper objectMapper,
		Path portPath,
		EventBus eventBus,
		Optional<Integer> baudRate,
		Duration commSpacing,
		Duration readTimeout,
		Duration writeTimeout,
		Duration commandResponseTimeout
	) throws SerialPortSetupFailedException {
		log.info("Setting up connection to MSS serial port: {}", portPath);
		this.portPath = portPath;
		this.eventBus = eventBus;
		this.objectMapper = objectMapper;
		this.commSpacing = commSpacing;
		this.commandResponseTimeout = commandResponseTimeout;
		this.readTimeout = readTimeout;

		SerialPort newPort;
		try {
			newPort = SerialPort.getCommPort(portPath.toString());
		} catch (SerialPortInvalidPortException e) {
			throw new SerialPortSetupFailedException(portPath, e);
		}

		baudRate.ifPresent(newPort::setBaudRate);

		newPort.addDataListener(new SerialPortDataListener() {
			@Override
			public int getListeningEvents() {
				return
//					SerialPort.LISTENING_EVENT_DATA_RECEIVED |
					SerialPort.LISTENING_EVENT_PORT_DISCONNECTED;
			}

			@Override
			public void serialEvent(SerialPortEvent serialPortEvent) {
				switch (serialPortEvent.getEventType()) {
					case SerialPort.LISTENING_EVENT_PORT_DISCONNECTED:
						newPort.closePort();
						break;
//					case SerialPort.LISTENING_EVENT_DATA_RECEIVED:
//						handleDataReceived(serialPortEvent);
//						break;
					default:
						log.info("Got unhandled event: {}", serialPortEvent.getEventType());
				}
			}
		});

		int tries = 0;
		do {
			if (!newPort.openPort((int) commSpacing.toMillis())) {
				int errCode = newPort.getLastErrorCode();

				if (tries >= 3) {
					log.error("FAILED to connect to serial port {}: {}", portPath, errCode);
					throw new SerialPortSetupFailedException(portPath.toString() + " - Error: " + errCode);
				}
				tries++;
				try {
					Thread.sleep(100);
				} catch (InterruptedException e) {
					throw new RuntimeException(e);
				}
			}
		} while (!newPort.isOpen());

		newPort.setComPortTimeouts(
			SerialPort.TIMEOUT_READ_BLOCKING | SerialPort.TIMEOUT_WRITE_BLOCKING,
			(int) readTimeout.toMillis(),
			(int) writeTimeout.toMillis()
		);

		log.info("Connection to MSS serial port setup: {}", portPath);

		this.port = newPort;

		this.readingThread = Thread.startVirtualThread(this::readThreadMain);
	}

	/**
	 * An atomic get/set the command response to pass a response from the reading thread and the one that sent a command and is waiting for a response.
	 *
	 * @param newResponse The optional response to set. Supply an empty to just get and unset.
	 * @return The optional command response held.
	 */
	private synchronized Optional<CommandResponse> getSetCommandResponse(Optional<CommandResponse> newResponse) {
		Optional<CommandResponse> output = Optional.ofNullable(this.returnedResponse);

		this.returnedResponse = newResponse.orElse(null);

		return output;
	}

	/**
	 * Gets the last command response received from a sent command.
	 *
	 * @return An optional holding a response
	 */
	public Optional<CommandResponse> getCommandResponse() {
		return this.getSetCommandResponse(Optional.empty());
	}

	/**
	 * Updates the comm-spacing deadline to now + configured spacing.
	 */
	public void updateNoCommBefore() {
		this.noCommBefore = Instant.now().plus(this.getCommSpacing());
	}

	/**
	 * Returns true if the minimum inter-message spacing has elapsed.
	 */
	public boolean pastCommSpacing() {
		if (this.getNoCommBefore() == null) {
			return true;
		}
		return !Instant.now().isBefore(this.getNoCommBefore());
	}

	/**
	 * Blocks until the minimum inter-message spacing has elapsed.
	 */
	public void waitForCommSpacing() {
		if (this.noCommBefore == null) {
			return;
		}
		Instant now = Instant.now();

		if (!this.pastCommSpacing()) {
			Duration waitTime = Duration.between(
				now,
				this.getNoCommBefore()
			);
			try {
				Thread.sleep(waitTime.toMillis() + 1); //plus one to ensure clear threshold
			} catch (InterruptedException e) {
				throw new RuntimeException("Failed to wait for comm spacing.", e);
			}
		}
	}


	/**
	 * Asserts the current thread holds the serial lock; throws otherwise.
	 */
	public void assertLockAcquired() throws SerialModuleLockRequiredException {
		if (!this.getLock().isHeldByCurrentThread()) {
			throw new SerialModuleLockRequiredException();
		}
	}


	/**
	 * Scoped lock token for a serial transaction.
	 * <p>
	 * Use in a try-with-resources block; {@link #close()} releases the lock and updates the comm-spacing deadline. Prefer {@link #startComm()} to acquire one.
	 */
	@AllArgsConstructor(access = AccessLevel.PRIVATE)
	public static class CommAction implements AutoCloseable {

		private final SerialPortWrapper wrapper;

		@Override
		public void close() {
			this.wrapper.updateNoCommBefore();
			this.wrapper.getLock().unlock();
		}
	}

	/**
	 * Acquires the serial lock and returns a scoped {@link CommAction} token.
	 * <p>
	 * Will block until acquired.
	 */
	public CommAction acquireLock() {
		this.lock.lock();
		return new CommAction(this);
	}

	/**
	 * Returns true if the underlying port is still open.
	 */
	public boolean isOpen() {
		return this.port.isOpen() && this.readingThread.isAlive();
	}

	/**
	 * Serializes {@code object} to JSON and writes it to the port.
	 * <p>
	 * Requires the lock, see {@link #acquireLock()}.
	 *
	 * @param object The command object to serialize and send.
	 */
	public void write(Object object) throws SerialModuleLockRequiredException {
		this.assertLockAcquired();

		byte[] buff;
		try {
			buff = this.getObjectMapper().writeValueAsBytes(object);
		} catch (JsonProcessingException e) {
			throw new RuntimeException("Somehow failed to write json of command.", e);
		}
		log.debug("Writing json to serial port: {}", new String(buff));
		this.port.writeBytes(buff, buff.length);
	}

	/**
	 * Begins a serial transaction: waits for spacing (if requested), checks port is open, and acquires the lock.
	 *
	 * @param waitForCommSpacing if true, blocks until inter-message spacing elapses
	 * @return a scoped {@link CommAction} that releases the lock on close
	 */
	public CommAction startComm(boolean waitForCommSpacing) throws SerialPortClosedException {
		if (!this.isOpen()) {
			throw new SerialPortClosedException();
		}
		if (waitForCommSpacing) {
			this.waitForCommSpacing();
		}

		return this.acquireLock();
	}

	/**
	 * Begins a serial transaction, waiting for inter-message spacing. Shorthand for {@link #startComm(boolean)} with {@code true}.
	 */
	public CommAction startComm() throws SerialPortClosedException {
		return this.startComm(true);
	}

	/**
	 * The main thread method for reading from the serial port.
	 * <p>
	 * Constantly listens for data to read. Reads data as it comes, and sends it to either the
	 * command response or the event bus depending on the data received.
	 */
	private void readThreadMain() {
		log.info("Starting port listening thread.");
		int bytesAvail = 0;
		while (this.isOpen() && this.doRead.get()) {
			bytesAvail = this.getPort().bytesAvailable();

			if (bytesAvail != 0) {
				log.info("Listening thread got bytes to read.");
				ObjectNode json;
				try {
					json = this.readJson();
				} catch (ModuleDataReceiveFailedException e) {
					log.error("Failed to read in json: ", e);
					continue;
				}

				try {
					if (json.has("msgType")) {
						log.info("Message received from module: {}", json);

						if (this.moduleSerialId == null) {
							log.warn("Recorded Module ID is null. Skipping.");
							continue;
						}
						Message m = this.getObjectMapper().treeToValue(json, Message.class);

						this.getEventBus().send(
							MssConnectionService.MSS_INCOMING_EVENT_BUS,
							ReceivedMessage.builder()
								.storageModuleId(this.getModuleSerialId())
								.message(m)
								.build()
						);
					} else if (json.has("status")) {
						log.info("Command response received from module: {}", json);
						CommandResponse r = this.getObjectMapper().treeToValue(json, CommandResponse.class);
						this.getSetCommandResponse(Optional.of(r));
					} else {
						log.warn("Received unknown data from module: {}", json);
					}
				} catch (JsonProcessingException e) {
					log.error("Failed to parse json to object: ", e);
					continue;
				}
			}

			try {
				Thread.sleep(50);
			} catch (InterruptedException e) {
				break;
			}
		}
		log.info("Serial port {} reading thread STOPPED.", this.portPath);
	}


	/**
	 * Reads a complete JSON object from the port using a brace-depth state machine.
	 * <p>
	 * Tracks string literal boundaries so that {@code '{'} / {@code '}'} characters inside JSON string values do not affect brace depth. Batches reads when bytes are already buffered, falling back to single-byte blocking reads while
	 * waiting for the device to respond.
	 *
	 * @return the parsed JSON node.
	 */
	private ObjectNode readJson() throws SerialModuleLockRequiredException, ModuleDataReceiveFailedException {
		final StringBuilder sb = new StringBuilder();

		log.debug("Reading JSON from serial port...");
		{
			final byte[] buffer = new byte[1];
			boolean complete = false;
			int braceDepth = 0;
			boolean inString = false;
			boolean escaped = false;
			Instant timeout = Instant.now().plus(this.getReadTimeout());

			while (!complete) {
				if (timeout.isBefore(Instant.now())) {
					throw new ModuleDataReceiveFailedException("Timeout hit for reading from a module.");
				}

				// Drain any bytes already buffered (bulk read)
				int avail = this.port.bytesAvailable();
				if (avail > 0) {
					int batchSize = Math.min(avail, buffer.length);
					int read = this.port.readBytes(buffer, batchSize);
					if (read <= 0) {
						continue;
					}
					//update timeout to reset, since we read
					timeout = Instant.now().plus(this.getReadTimeout());

					for (int i = 0; i < read && !complete; i++) {
						char c = (char) buffer[i];
						sb.append(c);

						if (escaped) {
							escaped = false;
						} else if (c == '\\') {
							escaped = true;
						} else if (c == '"') {
							inString = !inString;
						} else if (!inString) {
							if (c == '{') {
								braceDepth++;
							} else if (c == '}') {
								braceDepth--;
								if (braceDepth == 0) {
									complete = true;
								}
							}
						}
					}
				}

				// Block for next byte if JSON not yet complete
				if (!complete) {
					int read = this.port.readBytes(buffer, 1);
					if (read <= 0) {
						break; // timeout or port closed
					}

					char c = (char) buffer[0];
					sb.append(c);

					if (escaped) {
						escaped = false;
					} else if (c == '\\') {
						escaped = true;
					} else if (c == '"') {
						inString = !inString;
					} else if (!inString) {
						if (c == '{') {
							braceDepth++;
						} else if (c == '}') {
							braceDepth--;
							if (braceDepth == 0) {
								complete = true;
							}
						}
					}
				}

			}
		}

		String output = sb.toString().trim();
		log.debug("Got json: {}", output);
		JsonNode outJson = null;
		try {
			outJson = this.getObjectMapper().readTree(output);
		} catch (JsonProcessingException e) {
			throw new ModuleDataReceiveFailedException("Failed to parse json from data received: " + e.getMessage(), e);
		}

		if (!outJson.isObject()) {
			throw new ModuleDataReceiveFailedException("Failed to parse json from serial port; parsed json was not an object.");
		}

		return (ObjectNode) outJson;
	}

	/**
	 * Closes the underlying serial port under the lock.
	 */
	@Override
	public void close() {
		try (
			CommAction r = this.acquireLock()
		) {
			while(this.readingThread.isAlive()){
				this.doRead.compareAndSet(true, false);
			}
			while (this.port.isOpen() && !this.port.closePort()) {
				log.warn("Could not close serial port.");
			}
		}
	}
}
