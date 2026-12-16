package tech.ebp.oqm.plugin.imageSearch.model.search.results;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.NonNull;
import tech.ebp.oqm.plugin.imageSearch.model.Model;

/**
 * An individual image finding to be submitted to a {@link SearchResults} object.
 */
@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ImageFinding {

	@NotNull
	@NonNull
	String itemId;

	@NotNull
	@NonNull
	String imageId;

	@NotNull
	@NonNull
	Integer imageRevision;

	@NotNull
	@NonNull
	Model model;

	@NotNull
	@NonNull
	Double score;

	/**
	 * Converts this finding into the single search result held within {@link SearchResult}
	 * @return
	 */
	public ImageModelResult toImageModel(){
		return new ImageModelResult(this.model, this.imageId, this.imageRevision, this.getScore());
	}
}
