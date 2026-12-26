package tech.ebp.oqm.core.api.interfaces.endpoints.interactingEntity;

import io.quarkus.security.Authenticated;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.extensions.Extension;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.eclipse.microprofile.openapi.annotations.tags.Tags;
import tech.ebp.oqm.core.api.interfaces.endpoints.EndpointProvider;
import tech.ebp.oqm.core.api.interfaces.endpoints.ObjectProvider;
import tech.ebp.oqm.core.api.model.object.interactingEntity.InteractingEntity;
import tech.ebp.oqm.core.api.model.object.interactingEntity.InteractingEntityReference;
import tech.ebp.oqm.core.api.model.rest.search.InteractingEntitySearch;
import tech.ebp.oqm.core.api.service.mongo.InteractingEntityService;
import tech.ebp.oqm.core.api.service.mongo.search.SearchResult;

@Slf4j
@Path(EndpointProvider.ROOT_API_ENDPOINT_V1 + "/interacting-entity")
@Tags({@Tag(name = "Interacting Entities", description = "Endpoints for dealing with interacting entities.")})
@RequestScoped
public class InteractingEntityEndpoints extends EndpointProvider {

	//TODO:: add search, get, history endpoints

	@Inject
	InteractingEntityService interactingEntityService;

	@GET
	@Operation(
		summary = "Searches the interacting entities.",
		extensions = @Extension(name = "x-oqm-requirements", value = "[\"OQMCA-3.5.1\", \"OQMCA-3.5.2\"]", parseValue = true)
	)
	@APIResponse(
		responseCode = "200",
		description = "Entities searched."
	)
	@APIResponse(
		responseCode = "404",
		description = "No item found to get.",
		content = @Content(mediaType = "text/plain")
	)

	@Authenticated
	@Produces(MediaType.APPLICATION_JSON)
	public SearchResult<InteractingEntity> search(
		@BeanParam InteractingEntitySearch search
	) {
		return this.getInteractingEntityService().search(search);
	}

	@GET
	@Path("/self")
	@Operation(
		summary = "Gets your interacting entity object."
	)
	@APIResponse(
		responseCode = "200",
		description = "Your interacting entity object"
	)
	@APIResponse(
		responseCode = "404",
		description = "No item found to get.",
		content = @Content(mediaType = "text/plain")
	)
	@Authenticated
	@Produces(MediaType.APPLICATION_JSON)
	public InteractingEntity getSelf() {
		return this.getInteractingEntity();
	}

	@GET
	@Path("{entityId}")
	@Operation(
		summary = "Gets an interacting entity reference."
	)
	@APIResponse(
		responseCode = "200",
		description = "Item added.",
		content = @Content(
			mediaType = "application/json",
			schema = @Schema(
				implementation = InteractingEntity.class
			)
		)
	)
	@APIResponse(
		responseCode = "404",
		description = "No item found to get.",
		content = @Content(mediaType = "text/plain")
	)
	@Authenticated
	@Produces(MediaType.APPLICATION_JSON)
	public InteractingEntity getInteractingEntity(
		@PathParam("entityId") ObjectId entityId
	) {
		return this.interactingEntityService.get(entityId);
	}

	@GET
	@Path("{entityId}/reference")
	@Operation(
		summary = "Gets the reference object for an interacting entity."
	)
	@APIResponse(
		responseCode = "200",
		description = "Item added.",
		content = @Content(
			mediaType = "application/json",
			schema = @Schema(
				implementation = InteractingEntityReference.class
			)
		)
	)
	@APIResponse(
		responseCode = "404",
		description = "No entity found to get.",
		content = @Content(mediaType = "text/plain")
	)
	@Authenticated
	@Produces(MediaType.APPLICATION_JSON)
	public Response getInteractingEntityReference(
		@PathParam("entityId") ObjectId entityId
	) {
		InteractingEntity entity = this.interactingEntityService.get(entityId);

		if (entity == null) {
			return Response.status(Response.Status.NOT_FOUND).build();
		}

		log.info("Getting reference for entity {} (from id {})", entity, entityId);
		return Response.ok(
			new InteractingEntityReference(entity)
		).build();
	}
}
