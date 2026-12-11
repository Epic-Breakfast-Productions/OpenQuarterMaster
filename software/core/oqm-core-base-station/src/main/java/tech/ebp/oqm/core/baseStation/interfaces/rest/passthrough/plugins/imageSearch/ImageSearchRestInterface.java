package tech.ebp.oqm.core.baseStation.interfaces.rest.passthrough.plugins.imageSearch;

import io.quarkus.security.Authenticated;
import io.smallrye.mutiny.Uni;
import jakarta.enterprise.context.RequestScoped;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.eclipse.microprofile.openapi.annotations.tags.Tags;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import tech.ebp.oqm.core.baseStation.interfaces.rest.passthrough.PassthroughProvider;
import tech.ebp.oqm.core.baseStation.model.plugin.ImageSearch;
import tech.ebp.oqm.core.baseStation.service.plugin.imageSearch.ImageSearchPluginClient;

@Slf4j
@Path(PassthroughProvider.PASSTHROUGH_API_PLUGIN_ROOT + "/imageSearch")
@Tags({@Tag(name = "Plugin - Image Search", description = "Endpoints for searching for items based on image.")})
@Authenticated
@RequestScoped
public class ImageSearchRestInterface extends PassthroughProvider {

	@RestClient
	ImageSearchPluginClient imageSearchPluginClient;

	@POST
	@Path("/search")
	@Produces(MediaType.APPLICATION_JSON)
	public Uni<Response> search(@BeanParam ImageSearch request) {
		return this.handleCall(
			this.imageSearchPluginClient.search(
				this.getBearerHeaderStr(),
				this.getSelectedDb(),
				request
			)
		);
	}

	@GET
	@Path("/status")
	@Produces(MediaType.APPLICATION_JSON)
	public Uni<Response> getStatus(){
		return this.handleCall(
			this.imageSearchPluginClient.getStatus(this.getBearerHeaderStr())
		);
	}

	@GET
	@Path("/modelManage/synchronize")
	@Produces(MediaType.APPLICATION_JSON)
	public Uni<Response> synchronize(){
		return this.handleCall(
			this.imageSearchPluginClient.synchronize(this.getBearerHeaderStr())
		);
	}

	@DELETE
	@Path("/modelManage/synchronize")
	@Produces(MediaType.APPLICATION_JSON)
	public Uni<Response> clearAndSynchronize(){
		return this.handleCall(
			this.imageSearchPluginClient.clearAndSynchronize(this.getBearerHeaderStr())
		);
	}
}