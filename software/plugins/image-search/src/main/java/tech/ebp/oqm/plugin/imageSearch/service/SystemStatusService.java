package tech.ebp.oqm.plugin.imageSearch.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.plugin.imageSearch.interfaces.event.OqmCoreEventsHandler;
import tech.ebp.oqm.plugin.imageSearch.model.SystemStatus;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetProvider;

/**
 * Service to centralize status reporting.
 */
@Slf4j
@ApplicationScoped
public class SystemStatusService {

	@Inject
	ResnetProvider resnetProvider;

	@Inject
	OqmCoreEventsHandler oqmCoreEventsHandler;

	public SystemStatus getStatus() {
		return SystemStatus.builder()
			.handlingEvent(this.oqmCoreEventsHandler.isProcessing())
			.processingResnet(this.resnetProvider.isProcessing())
			.build();
	}
}
