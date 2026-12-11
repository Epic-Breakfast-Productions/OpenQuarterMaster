package tech.ebp.oqm.core.baseStation.service.plugin.imageSearch;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;
import tech.ebp.oqm.core.baseStation.interfaces.rest.passthrough.plugins.externalItemSearch.ItemLookupRestInterface;
import tech.ebp.oqm.core.baseStation.model.plugin.ImageSearch;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.Constants;

@Path("/api/v1")
@RegisterRestClient(configKey = "imageSearch")
public interface ImageSearchPluginClient {

	@POST
	@Path("/{oqmDbIdOrName}/imageSearch")
	@Consumes(MediaType.MULTIPART_FORM_DATA)
	@Produces(MediaType.APPLICATION_JSON)
	Uni<ObjectNode> search(
		@HeaderParam(Constants.AUTH_HEADER_NAME) String token,
		@PathParam("oqmDbIdOrName") String oqmDbIdOrName,
		@BeanParam ImageSearch search
	);

	@GET
	@Path("/status")
	@Produces(MediaType.APPLICATION_JSON)
	Uni<ObjectNode> getStatus(@HeaderParam(Constants.AUTH_HEADER_NAME) String token);

	@GET
	@Path("/modelManage/synchronize")
	@Produces(MediaType.APPLICATION_JSON)
	Uni<Void> synchronize(@HeaderParam(Constants.AUTH_HEADER_NAME) String token);

	@DELETE
	@Path("/modelManage/synchronize")
	@Produces(MediaType.APPLICATION_JSON)
	Uni<Void> clearAndSynchronize(@HeaderParam(Constants.AUTH_HEADER_NAME) String token);


}
