package tech.ebp.oqm.plugin.imageSearch.interfaces.event;

import jakarta.inject.Inject;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.reactive.messaging.*;

import jakarta.enterprise.context.ApplicationScoped;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventType;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.HistoryEventFilter;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.ObjectType;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ImageProcessFailedException;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetProvider;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetVectorRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

@Slf4j
@ApplicationScoped
public class OqmCoreEventsHandler {

	private static final HistoryEventFilter.FilterOptions IMAGE_FILTER = HistoryEventFilter.FilterOptions.builder().objectType(List.of(ObjectType.Image)).build();
	private static final HistoryEventFilter.FilterOptions NEW_OR_UPDATED_IMAGE_FILTER = HistoryEventFilter.FilterOptions.builder().eventType(List.of(EventType.CREATE, EventType.FILE_NEW_VERSION)).build();
	private static final HistoryEventFilter.FilterOptions DELETED_IMAGE_FILTER = HistoryEventFilter.FilterOptions.builder().eventType(List.of(EventType.DELETE)).build();

	@Inject
	ResnetProvider resnetProvider;
	@Inject
	ResnetVectorRepository resnetVectorRepository;


	@Getter(AccessLevel.PROTECTED)
	AtomicInteger isProcessingCount = new AtomicInteger(0);

	@Getter(AccessLevel.PROTECTED)
	Instant lastProcess = null;

	/**
	 * Consume the message from the OQM Core api Events Channel.
	 *
	 * If an exception that isn't an {@link ImageProcessFailedException}, assumed something wrong with
	 * the setup or connections. Otherwise, assume something wrong with the message or associated data.
	 **/
	@Incoming("oqm-events")
	public void receive(EventNotificationWrapper message) {
		log.debug("Received message: {}", message);
		try {
			if (
				HistoryEventFilter.filter(message, IMAGE_FILTER)
			) {
				try {
					this.isProcessingCount.incrementAndGet();
					if (HistoryEventFilter.filter(message, NEW_OR_UPDATED_IMAGE_FILTER)) {
						log.info("Received {} event for image: {} / {}", message.getEvent().get("type").asText(), message.getEvent().get("objectId").asText(), message);
						this.resnetProvider.processImage(message.getDatabase(), message.getEvent().get("objectId").asText());
					} else if (HistoryEventFilter.filter(message, DELETED_IMAGE_FILTER)) {
						log.info("Received DELETE event for image: {} / {}", message.getEvent().get("objectId").asText(), message);
						this.resnetVectorRepository.deleteImage(message.getDatabase(), message.getEvent().get("objectId").asText());
					}
				} finally {
					this.lastProcess = Instant.now();
					this.isProcessingCount.decrementAndGet();
				}
			}
		} catch (ImageProcessFailedException e){
			log.error("FAILED to process image from message. Likely an issue with the image given. Message: {} ", message, e);
		} catch (RuntimeException e) {
			log.error("FAILED to process image from message. Failure in non-image related thing. Message: {}", message, e);
			throw e;
		}
	}

	public boolean isProcessing() {
		boolean processing = this.getIsProcessingCount().get() > 0 ||
			(
				this.getLastProcess() != null &&
					Duration.between(this.getLastProcess(), Instant.now()).getSeconds() < 5
			);

		return processing;
	}
}
