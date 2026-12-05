package tech.ebp.oqm.plugin.imageSearch.model.search.results;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.plugin.imageSearch.model.Model;

import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Slf4j
//@QuarkusTest
public class SearchResultsTest {

//	@Inject
	ObjectMapper objectMapper = new ObjectMapper();

	@Test
	public void testCreate(){
		SearchResults results = new SearchResults(75, 5, 6);

		assertEquals(0, results.getNumItems());
		assertEquals(0, results.getNumImageResultsTotal());
		assertEquals(0, results.getNumImageResults());
		assertEquals(5, results.getNumItemResultsMax());
		assertEquals(6, results.getNumImagesPerItemMax());
		assertEquals(0.0, results.getAvgScore());
		assertEquals(0.0, results.getMinScore());
		assertEquals(0.0, results.getMaxScore());
	}

	@Test
	public void testSerializationEmpty() throws JsonProcessingException {
		SearchResults results = new SearchResults(75, 5, 6);

		log.info("Results json: {}", objectMapper.writeValueAsString(results));
	}

	@Test
	public void testSerialization() throws JsonProcessingException {
		SearchResults results = new SearchResults(75, 5, 6);

		results.add(
			ImageFinding.builder()
				.itemId("item")
				.imageId("image")
				.imageRevision(1)
				.model(Model.RESNET_v2)
				.score(0.5)
				.build()
		);

		log.info("Results json: {}", objectMapper.writeValueAsString(results));
	}

	@Test
	public void testAddOne() throws JsonProcessingException {
		SearchResults results = new SearchResults(75, 5, 6);

		results.add(
			ImageFinding.builder()
				.itemId("item")
				.imageId("image")
				.imageRevision(1)
				.model(Model.RESNET_v2)
				.score(0.75)
				.build()
		);

		assertEquals(1, results.getNumImageResults());
		assertEquals(1, results.getNumItems());
		assertEquals(1, results.getNumImageResultsTotal());
		assertEquals(1, results.getNumItemResultsTotal());
		assertEquals(0.75, results.getMaxScore());
		assertEquals(0.75, results.getMinScore());
		assertEquals(0.75, results.getAvgScore());
	}

	@Test
	public void testAddOneBelowScore() throws JsonProcessingException {
		SearchResults results = new SearchResults(75, 5, 6);

		results.add(
			ImageFinding.builder()
				.itemId("item")
				.imageId("image")
				.imageRevision(1)
				.model(Model.RESNET_v2)
				.score(0.5)
				.build()
		);

		assertEquals(0, results.getNumImageResults());
		assertEquals(0, results.getNumItems());
		assertEquals(0, results.getNumImageResultsTotal());
		assertEquals(0, results.getNumItemResultsTotal());
		assertEquals(0.0, results.getMaxScore());
		assertEquals(0.0, results.getMinScore());
		assertEquals(0.0, results.getAvgScore());
	}

	@Test
	public void testAddUpToItemThreshold() throws JsonProcessingException {
		SearchResults results = new SearchResults(50, 5, 6);

		for(int i = 0; i < 5; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item-"+i)
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(0.5)
					.build()
			);
		}

		assertEquals(5, results.getNumImageResults());
		assertEquals(5, results.getNumItems());
		assertEquals(5, results.getNumImageResultsTotal());
		assertEquals(5, results.getNumItemResultsTotal());
		assertEquals(0.5, results.getMaxScore());
		assertEquals(0.5, results.getMinScore());
		assertEquals(0.5, results.getAvgScore());
	}

	@Test
	public void testAddUpToImagePerItemThresholdSameItem() throws JsonProcessingException {
		SearchResults results = new SearchResults(50, 5, 6);

		for(int i = 0; i < 6; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item")
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(0.5)
					.build()
			);
		}

		assertEquals(6, results.getNumImageResults());
		assertEquals(1, results.getNumItems());
		assertEquals(6, results.getNumImageResultsTotal());
		assertEquals(1, results.getNumItemResultsTotal());
		assertEquals(0.5, results.getMaxScore());
		assertEquals(0.5, results.getMinScore());
		assertEquals(0.5, results.getAvgScore());
	}

	@Test
	public void testAddPastItemThreshold() throws JsonProcessingException {
		SearchResults results = new SearchResults(50, 5, 6);

		for(int i = 0; i < 6; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item-"+i)
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(0.5)
					.build()
			);
		}

		assertEquals(6, results.getNumImageResults());
		assertEquals(5, results.getNumItems());
		assertEquals(6, results.getNumImageResultsTotal());
		assertEquals(6, results.getNumItemResultsTotal());
		assertEquals(0.5, results.getMaxScore());
		assertEquals(0.5, results.getMinScore());
		assertEquals(0.5, results.getAvgScore());
	}

	@Test
	public void testAddPastImagePerItemThresholdSameItem() throws JsonProcessingException {
		SearchResults results = new SearchResults(50, 5, 6);

		for(int i = 0; i < 7; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item")
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(0.5)
					.build()
			);
		}

		assertEquals(6, results.getNumImageResults());
		assertEquals(1, results.getNumItems());
		assertEquals(7, results.getNumImageResultsTotal());
		assertEquals(1, results.getNumItemResultsTotal());
		assertEquals(0.5, results.getMaxScore());
		assertEquals(0.5, results.getMinScore());
		assertEquals(0.5, results.getAvgScore());
	}

	@Test
	public void testAddManyPastThresholdDiffItem() throws JsonProcessingException {
		SearchResults results = new SearchResults(0, 5, 6);

		for(int i = 0; i < 1000; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item-"+(i%5))
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score((i%10)*0.1)
					.build()
			);
		}

		log.info("Results: {}", results);

		assertEquals(30, results.getNumImageResults());
		assertEquals(5, results.getNumItems());
		assertEquals(1000, results.getNumImageResultsTotal());
		assertEquals(5, results.getNumItemResultsTotal());
		assertEquals(0.9, results.getMaxScore());
//		assertEquals(0.5, results.getMinScore());
//		assertEquals(0.9, results.getAverageScore());
	}

	@Test
	public void testResultsComparatorInSet(){
		SearchResults results = new SearchResults(50, 5, 6);
//		Comparator<? super SearchResult> c = results.getResults().comparator();

		SearchResult r1 = SearchResult.builder()
							  .itemId("item")
							  .build();

		results.getResults().add(r1);

		assertTrue(results.getResults().remove(r1));
	}

	@Test
	public void testAddManyPastThresholdRand() throws JsonProcessingException {
		SearchResults results = new SearchResults(0, 10, 25);

		Random random = new Random();

		for(int i = 0; i < 10_000; i++) {
			results.add(
				ImageFinding.builder()
					.itemId("item-"+(i%5))
					.imageId("image-"+i)
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(random.nextDouble(0,1))
					.build()
			);
		}

		log.info("Results: {}", results);
		//TODO:: rework assertions
//		assertEquals(25, results.getNumImageResults());
//		assertEquals(1, results.getNumItems());
//		assertEquals(10_000, results.getNumImageResultsTotal());
//		assertEquals(0.9, results.getMaxScore());
//		assertEquals(0.1, results.getMinScore());
//		assertEquals(0.5, results.getAverageScore());
	}

	@Test
	public void testAddDuplicate(){
		SearchResults results = new SearchResults(0, 5, 6);

		results.add(
			ImageFinding.builder()
				.itemId("item")
				.imageId("image")
				.imageRevision(1)
				.model(Model.RESNET_v2)
				.score(0.5)
				.build()
		);

		SearchResult og = results.getResults().first();

		assertThrows(
			IllegalArgumentException.class,
			()->results.add(
				ImageFinding.builder()
					.itemId("item")
					.imageId("image")
					.imageRevision(1)
					.model(Model.RESNET_v2)
					.score(0.5)
					.build()
			)
		);

		assertEquals(1, results.getNumImageResults());
		assertEquals(1, results.getNumItems());
		assertEquals(1, results.getNumImageResultsTotal());
		assertEquals(1, results.getNumItemResultsTotal());
		assertEquals(0.5, results.getMaxScore());
		assertEquals(0.5, results.getMinScore());
		assertEquals(0.5, results.getAvgScore());

		assertTrue(results.getResults().contains(og));
	}

}
