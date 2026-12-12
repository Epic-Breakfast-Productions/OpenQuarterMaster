package tech.ebp.oqm.plugin.imageSearch.interfaces.rest;

import com.fasterxml.jackson.databind.node.ObjectNode;
import io.quarkus.test.common.http.TestHTTPEndpoint;
import io.quarkus.test.junit.QuarkusTest;
import lombok.extern.slf4j.Slf4j;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;
import tech.ebp.oqm.plugin.imageSearch.testResources.TestImageRef;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.stream.Stream;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static tech.ebp.oqm.plugin.imageSearch.interfaces.rest.ImageSearchEndpoint.BAD_IMAGE_MESSAGE;

@Slf4j
@QuarkusTest
@TestHTTPEndpoint(ImageSearchEndpoint.class)
class ImageSearchEndpointTest extends RunningServerTest {

	private static Map<Path, TestImageRef> PATHS_TO_IDS = null;

	public static Stream<Arguments> imageArgs(){
		return validTestImagesStream()
			.stream()
			.map(Arguments::of);
	}
	public static Stream<Arguments> invalidImageArgs(){
		return invalidTestImagesStream()
			.stream()
			.map(Arguments::of);
	}

	public ImageSearchEndpointTest(){
		super(false, true);
	}

	@BeforeAll
	public static void setUp() {
		log.info("Setting up for image search endpoints test.");
		PATHS_TO_IDS = setupOqmDbAndAwaitProcessing(getTestDb());
		log.info("DONE setting up for image search endpoints test.");
	}

	@AfterAll
	public static void tearDown(){
//		Config cfg = ConfigProvider.getConfig();
//		Iterable<String> keys = cfg.getPropertyNames();
//
//		log.info("Tear down Config:");
//		for(String curKey : keys){
//			log.info("\t{} -> {}", curKey, cfg.getConfigValue(curKey).getValue());
//		}

		cleanUp();
	}

	@ParameterizedTest
	@MethodSource("imageArgs")
	public void testSearchEndpointBasic(Path testImage) throws IOException {
		log.info("Testing search of image: {}", testImage);
		ObjectNode result = given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(200)
			.extract().as(ObjectNode.class);
		log.info("Got search result: {}", result);

		TestImageRef expectedTopResultImageRef = PATHS_TO_IDS.get(testImage);

		assertEquals(expectedTopResultImageRef.getItemId(), result.get("results").get(0).get("itemId").asText());
		assertEquals(expectedTopResultImageRef.getImageId(), result.get("results").get(0).get("images").get(0).get("imageId").asText());
		assertEquals(expectedTopResultImageRef.getRevision(), result.get("results").get(0).get("images").get(0).get("imageRevision").asInt());
	}

	@ParameterizedTest
	@MethodSource("invalidImageArgs")
	public void testSearchEndpointInvalidImage(Path testImage) throws IOException {
		log.info("Testing search of invalid image: {}", testImage);
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400)
			.body(Matchers.equalTo(BAD_IMAGE_MESSAGE));
	}

	@Test
	public void testSearchEndpointInvalidDatabase() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", "foo")
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMaxItemResultsNaN() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("maxItemResults", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMaxItemResultsLt1() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("maxItemResults", "0")
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}


	@Test
	public void testSearchEndpointInvalidMaxImagesPerItemResultsNaN() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("maxImagesPerItem", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMaxImagesPerItemResultsLt1() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("maxImagesPerItem", "0")
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMatchScoreThresholdNaN() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("matchScoreThreshold", testImage.getFileName().toString())
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMatchScoreThresholdLt0() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("matchScoreThreshold", "-1")
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}

	@Test
	public void testSearchEndpointInvalidMatchScoreThresholdLt100() throws IOException {
		Path testImage = validTestImagesStream().getFirst();
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.multiPart("file", testImage.getFileName().toString(), Files.newInputStream(testImage))
			.formParam("fileName", testImage.getFileName().toString())
			.formParam("matchScoreThreshold", "101")
			.pathParam("oqmDbIdOrName", getTestDb())
			.post()
			.then()
			.statusCode(400);
	}


//	@Test
//	public void testSearchEndpointMulti(){
//		//TODO:: multiple searches at once
//	}

}
