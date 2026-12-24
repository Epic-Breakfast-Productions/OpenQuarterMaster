package tech.ebp.oqm.plugin.alertMessenger.interfaces.ui;

import io.quarkus.qute.Location;
import io.quarkus.qute.Template;
import io.quarkus.qute.TemplateInstance;
import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.Blocking;
import jakarta.annotation.security.PermitAll;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import lombok.Getter;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.useralerts.UserAlerts;
import tech.ebp.oqm.plugin.alertMessenger.useralerts.UserAlertsService;

import java.util.List;
import java.util.Optional;

/**
 * A Simple splash page to show, and direct to swagger.
 */
@Blocking
@Path("/")
@Tag(name = "UI", description = "UI endpoints")
@PermitAll
@Produces(MediaType.TEXT_HTML)
@RequestScoped
public class IndexUi {

	@Inject
	ConnectionDetailsService connectionDetailsService;

	@Inject
	UserAlertsService userAlertsService;

	@Inject
	@RestClient
	OqmCoreApiClientService oqmCoreApiClientService;

	@Inject
	JsonWebToken jwt;

	@Getter
	@Inject
	@Location("webui/pages/index")
	Template pageTemplate;

	@Inject
	@Location("webui/pages/alerts")
	Template alertsTemplate;

	@Inject
	@Location("webui/pages/connections")
	Template connectionsTemplate;

	@Getter
	@HeaderParam("x-forwarded-prefix")
	Optional<String> forwardedPrefix;

	@GET
	@Path("index.html")
	@Produces(MediaType.TEXT_HTML)
	@Operation(summary = "Simple index content to lead user to more resources. Same as / .")
	public TemplateInstance getIndex() {
		return this.pageTemplate.instance();
	}

	@GET
	@Path("alerts.html")
	@Authenticated
	public TemplateInstance getAlerts() {

		String userId = oqmCoreApiClientService
			.interactingEntityGetSelf("Bearer " + jwt.getRawToken())
			.await().indefinitely()
			.getId();

		List<UserAlerts> alerts = userAlertsService.getForUser(userId, 0, 20);

		return alertsTemplate.instance()
			.data("alerts", alerts);
	}

	@GET
	@Path("connections.html")
	@Authenticated
	public TemplateInstance getConnections() {

		String userId = oqmCoreApiClientService
			.interactingEntityGetSelf("Bearer " + jwt.getRawToken())
			.await().indefinitely()
			.getId();

		List<ConnectionDetails> connectionDetails = connectionDetailsService.getForUser(userId, 0, 20);

		return connectionsTemplate.instance()
			.data("connectionDetails", connectionDetails);
	}
}
