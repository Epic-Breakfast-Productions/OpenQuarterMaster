package tech.ebp.oqm.plugin.imageSearch.testResources.testClasses;

import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.NoArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.TestInfo;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.CoreApiLibTestDbManager;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.objectHelpers.ImageHelper;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.objectHelpers.ItemHelper;
import tech.ebp.oqm.plugin.imageSearch.testResources.TestImageRef;

import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static io.restassured.RestAssured.given;
import static org.junit.jupiter.api.Assertions.fail;


@Slf4j
@Execution(ExecutionMode.SAME_THREAD)
@NoArgsConstructor
public abstract class RunningServerTest extends WebServerTest {

	private static final String TEST_DB_NAME = "default";
	private static String TEST_DB_ID = null;

	public static final String VALID_TEST_IMG_DIR = "./dev/testImages/";
	public static final String INVALID_TEST_IMG_DIR = "./dev/unsupportedTestImages/";

	public static String getTestDb(){
		if(TEST_DB_ID == null) {
			TEST_DB_ID = CoreApiLibTestDbManager.getOqmDbId(TEST_DB_NAME, TestAuthHelper.getAuthHeaderString());
		}
		return TEST_DB_ID;
	}

	protected static List<Path> validTestImagesStream() {
		try (Stream<Path> stream = Files.list(Paths.get(VALID_TEST_IMG_DIR))) {
			return stream
				.filter(Files::isRegularFile)
//				.filter(path -> {return path.toString().endsWith(".jpg");})
				.toList();
		} catch (IOException e) {
			throw new RuntimeException(e);
		}
	}
	protected static List<Path> invalidTestImagesStream() {
		try (Stream<Path> stream = Files.list(Paths.get(INVALID_TEST_IMG_DIR))) {
			return stream
				.filter(Files::isRegularFile)
//				.filter(path -> {return path.toString().endsWith(".jpg");})
				.toList();
		} catch (IOException e) {
			throw new RuntimeException(e);
		}
	}

	boolean awaitProcessingAfterEach = true;
	boolean clearCoreApiAfterEach = true;

	protected RunningServerTest(boolean clearCoreApiAfterEach, boolean awaitProcessingAfterEach) {
		this.clearCoreApiAfterEach = clearCoreApiAfterEach;
		this.awaitProcessingAfterEach = awaitProcessingAfterEach;
	}

	@BeforeEach
	public void beforeEach(TestInfo testInfo) {
		log.info("Before test {}", testInfo.getTestMethod().get().getName());
	}

	@AfterEach
	public void afterEach(
		TestInfo testInfo
	) {
		log.info("Running after method for test {}", testInfo.getDisplayName());

		if (this.awaitProcessingAfterEach) {
			awaitProcessing();
		}

		if (this.clearCoreApiAfterEach) {
			cleanUp();
		}

		log.info("Completed after step.");
	}

	protected static void cleanUp() {
		CoreApiLibTestDbManager.clearAllDbs(TestAuthHelper.getAuthHeaderString());

//		given()
//			.basePath("")
//			.when()
//			.auth().oauth2(TestAuthHelper.getAuthToken())
//			.delete("/api/v1/modelManage/synchronize")
//			.then()
//			.statusCode(ACCEPTED);

		awaitProcessing();

		TEST_DB_ID = null;
	}


	/**
	 *
	 * @param dbName
	 */
	protected static Map<Path, TestImageRef> setupOqmDb(String dbName) {
		log.info("Setting up OQM Core API database with test images.");
		Map<Path, TestImageRef> output = new HashMap<>();
		List<Path> files = validTestImagesStream();

		for (Path path : files) {
			TestImageRef.TestImageRefBuilder refBuilder = TestImageRef.builder().path(path);
			log.info("Adding Item/ file: {}", path.getFileName());
			String fileName = path.getFileName().toString();
			String itemName = fileName.toLowerCase()
				.substring(0, fileName.lastIndexOf('.'))
				.replaceAll("_", " ")
				.strip();

			ObjectNode image = null;
			try {
				image = ImageHelper.newImage(
					TestAuthHelper.getAuthHeaderString(),
					dbName,
					fileName,
					path
				);
			} catch (IOException e) {
				throw new RuntimeException(e);
			}

			log.debug("Added image: {}", image);

			String imageId = image.get("id").asText();
			refBuilder.imageId(imageId);
			refBuilder.revision(image.get("latestRevision").asInt());
			ObjectNode curItem = ItemHelper.getItemTemplate("BULK");
			curItem.put("name", itemName);
			curItem.putArray("imageIds").add(imageId);

			curItem = ItemHelper.addItem(
				TestAuthHelper.getAuthHeaderString(),
				dbName,
				curItem
			);
			refBuilder.itemId(curItem.get("id").asText());

			log.debug("Added item: {}", curItem);
			output.put(path, refBuilder.build());
		}

		log.info("Completed setting up OQM Core API database with test images.");
		return output;
	}

	protected static boolean isProcessing() {
		try {
			return given()
				.basePath("")
				.when()
				.auth().oauth2(TestAuthHelper.getAuthToken())
				.get(URI.create("http://localhost:8081/api/v1/status"))
				.then()
				.statusCode(200)
				.extract().as(ObjectNode.class)
				.get("processing").asBoolean();
		} catch (Exception | AssertionError e) {
			log.warn("FAILED calling for status: ", e);
			return true;//just returning true to continue await loop
		}
	}

	protected static void awaitProcessing(Duration timeout) {
		Instant start = Instant.now();
		log.info("Waiting for processing of images to complete...");
		do {
			try {
				Thread.sleep(500);
			} catch (InterruptedException e) {
				throw new RuntimeException(e);
			}
			if (!isProcessing()) {
				log.info("Done processing.");
				return;
			}
		} while (Duration.between(start, Instant.now()).compareTo(timeout) < 0);

		fail("Failed to wait for processing to complete.");
	}

	protected static void awaitProcessing() {
		awaitProcessing(Duration.ofMinutes(5));
	}

	protected static Map<Path, TestImageRef> setupOqmDbAndAwaitProcessing(String oqmDb) {
		Map<Path, TestImageRef> output = setupOqmDb(oqmDb);
		try {
			Thread.sleep(500);
		} catch (InterruptedException e) {
			throw new RuntimeException(e);
		}
		awaitProcessing();
		return output;
	}

}