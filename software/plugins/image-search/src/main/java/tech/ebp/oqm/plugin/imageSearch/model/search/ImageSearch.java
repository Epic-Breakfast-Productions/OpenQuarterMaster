package tech.ebp.oqm.plugin.imageSearch.model.search;


import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.FormParam;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.core.MediaType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.jboss.resteasy.reactive.PartType;
import tech.ebp.oqm.plugin.imageSearch.model.Model;

import java.io.InputStream;
import java.util.Set;

@ToString
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ImageSearch {

	@Parameter(description = "The database we are concerning ourselves with.")
	@PathParam("oqmDbIdOrName")
	public String oqmDbIdOrName;

	@Parameter(description = "The file content to upload")
	@FormParam("file")
	@PartType(MediaType.APPLICATION_OCTET_STREAM)
	public InputStream file;

	@Parameter(description = "The name of the file")
	@FormParam("fileName")
	@PartType(MediaType.TEXT_PLAIN)
	public String fileName;

	@Parameter(description = "The max number of item results to return.")
	@FormParam("maxItemResults")
	@DefaultValue("10")
	@PartType(MediaType.TEXT_PLAIN)
	@Builder.Default
	@Min(1)
	public Integer maxItemResults = 10;

	@Parameter(description = "The max number of images per item to return.")
	@FormParam("maxImagesPerItem")
	@DefaultValue("5")
	@PartType(MediaType.TEXT_PLAIN)
	@Builder.Default
	@Min(1)
	public Integer maxImagesPerItem = 5;

	@Parameter(description = "The threshold of how similar the provided image should be to result images, in percent.")
	@FormParam("matchScoreThreshold")
	@DefaultValue("75")
	@Min(50) @Max(100)
	@PartType(MediaType.TEXT_PLAIN)
	@Builder.Default
	public Integer threshold = 75;

	@Parameter(description = "The models to use to identify the given image. Will use a default set if not/none specified.")
	@FormParam("models")
	@Builder.Default
	public Set<Model> models = Set.of();
}
