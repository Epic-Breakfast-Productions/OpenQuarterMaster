package tech.ebp.oqm.plugin.imageSearch.scheduled;

import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.plugin.imageSearch.model.SynchronizeEvent;

@Slf4j
@ApplicationScoped
public class StartupSync {

	@Inject
	Event<SynchronizeEvent> refreshEvent;

	void onStart(@Observes StartupEvent ev) {
		log.info("Kicking off startup synchronization.");
		this.refreshEvent.fireAsync(new SynchronizeEvent());
	}
}
