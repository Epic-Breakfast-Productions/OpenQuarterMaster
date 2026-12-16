package tech.ebp.oqm.plugin.imageSearch.service.imageSearch;

import com.fasterxml.jackson.databind.node.ObjectNode;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.time.StopWatch;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;
import tech.ebp.oqm.plugin.imageSearch.model.search.ImageSearch;
import tech.ebp.oqm.plugin.imageSearch.model.search.results.SearchResults;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetProvider;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetVectorRepository;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;


import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Slf4j
@QuarkusTest
class ImageSearchServiceTest extends RunningServerTest {

	@Inject
	ImageSearchService imageSearchService;

	@Inject
	ResnetProvider resnetProvider;

	@Inject
	ResnetVectorRepository resnetVectorRepository;

	@Getter
	@RestClient
	OqmCoreApiClientService oqmCoreApiClientService;

	@Test
	public void testBasicSearch() throws IOException {
		setupOqmDb(getTestDb());
		awaitProcessing(Duration.ofMinutes(5));
		log.info("Testing initVectors");

		StopWatch sw = StopWatch.createStarted();
		this.resnetProvider.synchronizeVectors(false);
		sw.stop();

		log.info("Finished initVectors in: {}", sw.getDuration());

		assertEquals(
			validTestImagesStream().size(),
			this.resnetVectorRepository.getNumVectors(getTestDb())
		);

		List<Path> images = validTestImagesStream();
		Path image = images.getFirst();
		SearchResults results = null;
		try (
			InputStream is = Files.newInputStream(image);
			) {
			results = this.imageSearchService.search(
				ImageSearch.builder()
					.oqmDbIdOrName(getTestDb())
					.file(is)
					.fileName("foo.png")
					.maxItemResults(10)
					.threshold(75)
					.build()
			);
		}
		log.info("Found results: {}", results);

		assertTrue(results.getNumImageResultsTotal() > 0, "Did not find any images/items that matched search.");

		ObjectNode item = this.getOqmCoreApiClientService()
			.invItemGet(TestAuthHelper.getAuthHeaderString(), getTestDb(), results.getResults().first().getItemId()).await().indefinitely();
		log.info("Item matched most: {}", item);

		ObjectNode imageFromItem = this.getOqmCoreApiClientService()
			.imageGet(TestAuthHelper.getAuthHeaderString(), getTestDb(), item.get("imageIds").get(0).asText()).await().indefinitely();
		log.info("Image from matched item: {}", imageFromItem);

		assertEquals(
			image.getFileName().toString(),
			imageFromItem.get("fileName").asText()
		);
	}
}
