package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.time.StopWatch;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ResnetFeatureVectorGenerationFailedException;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Slf4j
@QuarkusTest
class ResnetDataProcessorTest extends RunningServerTest {

	public static Stream<Arguments> validImageArgs(){
		return validTestImagesStream()
			.stream()
			.map(Arguments::of);
	}

	public static Stream<Arguments> invalidImageArgs(){
		return invalidTestImagesStream()
			.stream()
			.map(Arguments::of);
	}

	public static Stream<Arguments> comparisonImageArgs(){
		List<Path> images = validTestImagesStream();
		List<Arguments> output = new ArrayList<>();

		for(Path curImage : images){
			List<Path> otherImages = new ArrayList<>(images);
			otherImages.remove(curImage);

			output.add(Arguments.of(curImage, otherImages));
		}


		return output.stream();
	}

	@Inject
	ResnetDataProcessor resnetDataProcessor;

	public ResnetDataProcessorTest(){
		super(false, false);
	}

	@ParameterizedTest
	@MethodSource("validImageArgs")
	public void testGenFeatureVectorValidImages(Path testImage) throws IOException {
		log.info("Testing getting image feature vector of valid image: {}", testImage);

		float[] result;
		StopWatch sw = StopWatch.create();
		try(
			InputStream is = Files.newInputStream(testImage)
		) {
			sw.start();
			result = this.resnetDataProcessor.generateImageFeatureVector(is);
			sw.stop();
		}
		log.info("Got image feature vector. Size: {} Time to generate: {}", result.length, sw.getDuration());
	}

	@ParameterizedTest
	@MethodSource("invalidImageArgs")
	public void testGenFeatureVectorInvalidImages(Path testImage) throws IOException {
		log.info("Testing getting image feature vector of invalid image: {}", testImage);

		try(
			InputStream is = Files.newInputStream(testImage)
		) {
			assertThrows(
				ResnetFeatureVectorGenerationFailedException.class,
				()->{
					this.resnetDataProcessor.generateImageFeatureVector(is);
				}
			);
		}
	}

	@ParameterizedTest
	@MethodSource("validImageArgs")
	public void testCosineSimilaritySelf(Path testImage) throws IOException {
		log.info("Testing getting image feature vector of valid image: {}", testImage);

		float[] vector;
		try(
			InputStream is = Files.newInputStream(testImage)
		) {
			StopWatch sw = StopWatch.createStarted();
			vector = this.resnetDataProcessor.generateImageFeatureVector(is);
			sw.stop();
			log.info("Created feature vector in {}", sw.getDuration());
		}

		StopWatch sw = StopWatch.createStarted();
		double result = this.resnetDataProcessor.cosineSimilarity(vector, vector);
		sw.stop();
		log.info("Performed feature vector comparison in {}", sw.getDuration());

		log.info("Similarity: {}", result);
		assertTrue(
			result >= 0.999,
			"Similarity not within expected threshold; Similarity: " + result
		);
	}

	@ParameterizedTest
	@MethodSource("comparisonImageArgs")
	public void testCosineSimilarityOthers(Path testImage, List<Path> otherImages) throws IOException {
		log.info("Testing comparisons with all other images: {}", testImage);

		//generate vector for first image
		float[] testImageVector;
		try(
			InputStream is = Files.newInputStream(testImage)
		) {
			testImageVector = this.resnetDataProcessor.generateImageFeatureVector(is);
		}
		double selfScore = this.resnetDataProcessor.cosineSimilarity(testImageVector, testImageVector);

		double highestOtherScore = 0.0;
		Path highestOther = null;

		// do comparisons
		for(Path curOtherImage : otherImages){
			float[] otherVector;
			try(
				InputStream is = Files.newInputStream(curOtherImage)
			) {
				otherVector = this.resnetDataProcessor.generateImageFeatureVector(is);
			}
			double comparison = this.resnetDataProcessor.cosineSimilarity(testImageVector, otherVector);

			log.info("vs {}: {}", curOtherImage, comparison);

			assertTrue(
				selfScore > comparison,
				"Other image found to be more similar than self; Self: " + testImage + " Other: " + curOtherImage
			);

			if(comparison > highestOtherScore){
				highestOtherScore = comparison;
				highestOther = curOtherImage;
			}
		}

		log.info("Highest othe comparison: {} / {}", highestOther, highestOtherScore);
	}

	@Test
	public void testCosineSimNullImgOne(){
		assertThrows(NullPointerException.class, ()->{this.resnetDataProcessor.cosineSimilarity(null, new float[0]);});
	}
	@Test
	public void testCosineSimNullImgTwo(){
		assertThrows(NullPointerException.class, ()->{this.resnetDataProcessor.cosineSimilarity(new float[0], null);});
	}

	@Test
	public void testCosineSimWrongVectSize(){
		assertThrows(IllegalArgumentException.class, ()->{this.resnetDataProcessor.cosineSimilarity(new float[5], new float[5]);});
	}

}