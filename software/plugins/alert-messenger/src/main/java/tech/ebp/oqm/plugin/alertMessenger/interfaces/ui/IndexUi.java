package tech.ebp.oqm.plugin.alertMessenger.interfaces.ui;

import io.quarkus.qute.Location;
import io.quarkus.qute.Template;
import io.quarkus.qute.TemplateInstance;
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
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.eclipse.microprofile.openapi.annotations.tags.Tags;

import java.text.MessageFormat;
import java.util.Optional;

/**
 * A Simple splash page to show, and direct to swagger.
 */
@SuppressWarnings("LombokGetterMayBeUsed")
@Blocking
@Slf4j
@Path("/")
@Tags({@Tag(name = "UI", description = "UI endpoints")})
@PermitAll
@Produces(MediaType.TEXT_HTML)
@RequestScoped
public class IndexUi {

	@Getter
	@Inject
	@Location("webui/pages/index")
	Template pageTemplate;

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

}
