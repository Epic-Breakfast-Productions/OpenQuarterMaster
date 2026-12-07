package tech.ebp.oqm.plugin.imageSearch.testResources;

import lombok.*;

import java.nio.file.Path;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class TestImageRef {
	@NonNull
	Path path;
	@NonNull
	String imageId;
	@NonNull
	Integer revision;
	@NonNull
	String itemId;
}
