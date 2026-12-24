package tech.ebp.oqm.plugin.mssController.service.mssConn.connectors.serial;

import io.vertx.mutiny.core.eventbus.EventBus;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialModuleLockRequiredException;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialPortClosedException;
import tech.ebp.oqm.plugin.mssController.model.exception.module.serial.SerialPortSetupFailedException;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.command.response.CommandResponse;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.command.response.CommandResponseType;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.message.report.InventoryEventReport;
import tech.ebp.oqm.plugin.mssController.model.utils.ReceivedMessage;
import tech.ebp.oqm.plugin.mssController.service.mssConn.MssConnectionService;
import tech.ebp.oqm.plugin.mssController.testResources.serial.SocatProcess;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static tech.ebp.oqm.plugin.mssController.model.utils.JacksonUtils.OBJECT_MAPPER;

@Slf4j
class SerialPortWrapperTest {

	private SocatProcess process;
	private EventBus eventBus;

	private void setupTest() throws IOException {
		this.process = new SocatProcess();
		this.process.init();

		this.eventBus = mock(EventBus.class);
	}

	@AfterEach
	public void tearDown() {
		if (this.process != null) {
			this.process.close();
			this.process = null;
		}
	}

	@Test
	public void testCreate() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			log.info("Serial port wrapper created");
		}
	}

	@Test
	public void testCreateFailOpen() throws IOException, SerialPortSetupFailedException {
		SerialPortSetupFailedException e = assertThrows(
			SerialPortSetupFailedException.class,
			()->{
				new SerialPortWrapper(
					OBJECT_MAPPER,
					Path.of("/foo/bar"),
					this.eventBus,
					Optional.empty(),
					Duration.ofSeconds(1),
					Duration.ofSeconds(1),
					Duration.ofSeconds(1),
					Duration.ofSeconds(1)
				);
			}
		);

		log.info("Error: {}", e.getMessage(), e);
	}

	@Test
	public void testAssertLockNotLocked() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			assertThrows(
				SerialModuleLockRequiredException.class,
				serialPortWrapper::assertLockAcquired
			);
		}
	}

	@Test
	public void testAssertLockLocked() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			serialPortWrapper.acquireLock();
			serialPortWrapper.assertLockAcquired();
		}
	}

	@Test
	public void testWrapperCloses() throws IOException, SerialPortSetupFailedException, InterruptedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			this.process.close();

			Thread.sleep(250);

			assertFalse(serialPortWrapper.isOpen());
		}
	}

	@Test
	public void testCommSpacing() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			assertTrue(serialPortWrapper.pastCommSpacing());

			serialPortWrapper.updateNoCommBefore();

			assertFalse(serialPortWrapper.pastCommSpacing());

			serialPortWrapper.waitForCommSpacing();

			assertTrue(serialPortWrapper.pastCommSpacing());
		}
	}

	@Test
	public void testStartCommWhenClosed() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			serialPortWrapper.close();

			assertThrows(
				SerialPortClosedException.class,
				serialPortWrapper::startComm
			);
		}
	}

	@Test
	public void testClosesOnDeadSocat() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			this.process.close();

			assertFalse(serialPortWrapper.isOpen());
		}
	}

	private void writeToTestPort(String data) throws IOException {
		try (
			OutputStream os = Files.newOutputStream(this.process.getPortBLocation())
		) {
			os.write(data.getBytes());
		}
	}

	@Test
	public void testReadOneJson() throws IOException, SerialPortSetupFailedException {
		this.setupTest();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			serialPortWrapper.setModuleSerialId(UUID.randomUUID().toString());

			CommandResponse commandResponseOg = CommandResponse.builder()
													.status(CommandResponseType.OK)
													.build();


			String one = OBJECT_MAPPER.writeValueAsString(commandResponseOg);

			this.writeToTestPort(one.toString());

			try(
				SerialPortWrapper.CommAction a = serialPortWrapper.acquireLock()
			) {
				AtomicReference<Optional<CommandResponse>> responseOp = new AtomicReference<>();
				await()
					.atMost(Duration.ofSeconds(2))
					.until(()->{
						 responseOp.set(serialPortWrapper.getCommandResponse());
						 return responseOp.get().isPresent();
					});

				CommandResponse response = responseOp.get().get();

				assertEquals(commandResponseOg, response);

			}
		}
	}

	@Test
	public void testReadMultiJson() throws IOException, SerialPortSetupFailedException, InterruptedException {
		this.setupTest();

		String suid =UUID.randomUUID().toString();

		try (
			SerialPortWrapper serialPortWrapper = new SerialPortWrapper(
				OBJECT_MAPPER,
				this.process.getPortALocation(),
				this.eventBus,
				Optional.empty(),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1),
				Duration.ofSeconds(1)
			)
		) {
			serialPortWrapper.setModuleSerialId(suid);
			int num = 50;

			for(int i = 0; i < num; i++){
				this.writeToTestPort(OBJECT_MAPPER.writeValueAsString(new InventoryEventReport()));
				Thread.sleep(100);
			}

			try(
				SerialPortWrapper.CommAction a = serialPortWrapper.acquireLock()
			) {
				await()
					.atMost(Duration.ofSeconds(15))
					.untilAsserted(()->verify(eventBus, times(num)).send(MssConnectionService.MSS_INCOMING_EVENT_BUS, ReceivedMessage.builder().storageModuleId(suid).message(new InventoryEventReport()).build()));
			}
		}
	}

	//TODO:: bad json received, single
	//TODO:: bad json received, in between good
}
