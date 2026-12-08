package tech.ebp.oqm.plugin.imageSearch.health;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.health.HealthCheck;
import org.eclipse.microprofile.health.HealthCheckResponse;
import org.eclipse.microprofile.health.HealthCheckResponseBuilder;
import org.eclipse.microprofile.health.Startup;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetDataProcessor;

@Slf4j
@Startup
@ApplicationScoped
public class ResnetSetupHealthcheck implements HealthCheck {

	private static final String HEALTH_CHECK_NAME = "Resnet Model Initialization";

	@Inject
	@Getter(AccessLevel.PRIVATE)
	ResnetDataProcessor resnetDataProcessor;

	@Override
	public HealthCheckResponse call() {
		HealthCheckResponseBuilder builder = HealthCheckResponse.named(HEALTH_CHECK_NAME);

		if(!this.getResnetDataProcessor().modelLoaded()){
			builder.down();
		} else {
			builder.up();
		}

		return builder.build();
	}

}
