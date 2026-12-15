package tech.ebp.oqm.plugin.imageSearch.interfaces.rest;

import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.RequestScoped;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.BeanParam;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ResnetFeatureVectorGenerationFailedException;
import tech.ebp.oqm.plugin.imageSearch.model.search.ImageSearch;
import tech.ebp.oqm.plugin.imageSearch.model.search.results.SearchResults;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.ImageSearchService;

import java.io.IOException;

import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON;

@RolesAllowed("inventoryView")
@RequestScoped
@Path("/api/v1/{oqmDbIdOrName}/imageSearch")
public class ImageSearchEndpoint {

	public static final String BAD_IMAGE_MESSAGE = "Image given could not be processed.";

	@Inject
	ImageSearchService imageSearchService;

	@POST
	@Consumes(MediaType.MULTIPART_FORM_DATA)
	@Produces(APPLICATION_JSON)
	public Response search(@Valid @BeanParam ImageSearch query) throws IOException {
		try {
			return Response.ok(this.imageSearchService.search(query)).build();
		} catch (ResnetFeatureVectorGenerationFailedException e) {
			return Response.status(Response.Status.BAD_REQUEST).entity(BAD_IMAGE_MESSAGE).build();
		}
	}
}
