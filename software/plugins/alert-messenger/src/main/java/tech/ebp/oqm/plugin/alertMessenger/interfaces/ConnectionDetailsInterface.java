package tech.ebp.oqm.plugin.alertMessenger.interfaces;

import io.quarkus.security.Authenticated;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.UpdateConnectionRequest;
import tech.ebp.oqm.plugin.alertMessenger.service.ConnectionDetailsService;

import java.util.List;

@Path("/api/connection-details")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Authenticated
public class ConnectionDetailsInterface {

    @Inject
	ConnectionDetailsService service;

    @Inject
    JsonWebToken accessToken;

    @Inject
    @RestClient
    OqmCoreApiClientService coreApiClient;

    @GET
    public List<ConnectionDetails> getAll(
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("size") @DefaultValue("20") int size, @Context HttpHeaders headers) {
        return service.getForUser(currentUserId(headers), page, size);
    }

    @GET
    @Path("/admin")
    @RolesAllowed({"inventoryAdmin"})
    public List<ConnectionDetails> getAllForAdmin(
        @QueryParam("page") @DefaultValue("0") int page,
        @QueryParam("size") @DefaultValue("20") int size) {
        return service.getAll(page, size);
    }

    @GET
    @Path("/{id}")
    public ConnectionDetails get(@PathParam("id") String id, @Context HttpHeaders headers) {
        return service.get(id, currentUserId(headers));
    }

    @POST
    public ConnectionDetails create(@Valid ConnectionDetails details, @Context HttpHeaders headers) {
        return service.create(details, currentUserId(headers));
    }

    @PATCH
    @Path("/{id}")
    public ConnectionDetails update(@PathParam("id") String id, @Valid UpdateConnectionRequest request, @Context HttpHeaders headers) {
        return service.update(id, request, currentUserId(headers));
    }

    @DELETE
    @Path("/{id}")
    public void delete(@PathParam("id") String id, @Context HttpHeaders headers) {
        service.delete(id, currentUserId(headers));
    }

    private String currentUserId(HttpHeaders headers) {
        String authorization = headers.getHeaderString(HttpHeaders.AUTHORIZATION);
        if (authorization == null) {
            authorization = "Bearer " + accessToken.getRawToken();
        }
        return coreApiClient.interactingEntityGetSelf(authorization)
            .await().indefinitely().getId();
    }
}
