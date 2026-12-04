package tech.ebp.oqm.plugin.imageSearch.interfaces.rest;

import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.RequestScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import tech.ebp.oqm.plugin.imageSearch.model.SynchronizeEvent;

import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON;

@RolesAllowed("inventoryAdmin")
@RequestScoped
@Path("/api/v1/modelManage/")
public class ModelManagementEndpoints {

	@Inject
	Event<SynchronizeEvent> refreshEvent;

	@GET
	@Path("synchronize")
	@Consumes(MediaType.MULTIPART_FORM_DATA)
	@Produces(APPLICATION_JSON)
	public Response synchronizeAll() {
		this.refreshEvent.fireAsync(new SynchronizeEvent());

		return Response.accepted().build();
	}

	@DELETE
	@Path("synchronize")
	@Consumes(MediaType.MULTIPART_FORM_DATA)
	@Produces(APPLICATION_JSON)
	public Response synchronizeAllWithDelete() {
		this.refreshEvent.fireAsync(new SynchronizeEvent(true));

		return Response.accepted().build();
	}
}
