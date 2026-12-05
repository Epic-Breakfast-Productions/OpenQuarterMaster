package tech.ebp.oqm.plugin.imageSearch.service;

import io.quarkus.arc.All;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.plugin.imageSearch.interfaces.event.OqmCoreEventsHandler;
import tech.ebp.oqm.plugin.imageSearch.model.SystemStatus;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.ImageSearchProvider;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetDataProcessor;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetProvider;

import java.util.List;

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
