package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.mongodb.client.model.Filters;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInfo;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.files.FileUploadBody;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.searchObjects.ImageSearch;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.sso.KcClientAuthService;
import tech.ebp.oqm.plugin.imageSearch.model.resnet.ImageVector;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.Iterator;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

@Slf4j
@QuarkusTest
class ResnetProviderTest extends RunningServerTest {

	@Inject
	ResnetVectorRepository resnetVectorRepository;

	@Inject
	ResnetProvider resnetProvider;

	@Getter
	@Inject
	KcClientAuthService serviceAccountService;

	@Getter
	@RestClient
	OqmCoreApiClientService oqmCoreApiClientService;

	@Test
	public void testInitDb() throws InterruptedException {
		setupOqmDb(getTestDb());
		awaitProcessing(Duration.ofMinutes(5));

		assertEquals(
			testImagesStream().size(),
			this.resnetVectorRepository.getNumVectors(getTestDb())
		);

		this.resnetVectorRepository.deleteAll();

		log.info("Testing initDb");

		this.resnetProvider.synchronizeVectors();

		log.info("Finished initDb");

		assertEquals(
			testImagesStream().stream().count(),
			this.resnetVectorRepository.getNumVectors(getTestDb())
		);


		ObjectNode imageSearch = this.getOqmCoreApiClientService().imageSearch(
			this.getServiceAccountService().getAuthString(),
			getTestDb(),
			ImageSearch.builder().build()
		).await().indefinitely();

		assertEquals(
			imageSearch.get("numResultsForEntireQuery").asInt(),
			this.resnetVectorRepository.getNumVectors(getTestDb())
		);


		for (Iterator<ImageVector> it = this.resnetVectorRepository.getAllVectors(getTestDb()); it.hasNext(); ) {
			ImageVector imageVector = it.next();

			assertNotNull(imageVector.getImageId());
			assertNotNull(imageVector.getVector());

			this.getOqmCoreApiClientService().imageGet(//if no exception, then it exists
				this.getServiceAccountService().getAuthString(),
				getTestDb(),
				imageVector.getImageId()
			).await().indefinitely();
		}
	}

	@Test
	public void testInitDBRemoveDeletedVector() throws IOException {
		setupOqmDb(getTestDb());
		awaitProcessing(Duration.ofMinutes(5));

		ObjectNode image;
//		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
//			List<Path> files = stream
//					.filter(Files::isRegularFile)
//					.collect(Collectors.toList());
		ObjectId id = this.resnetVectorRepository.getTypedCollection().insertOne(
				ImageVector.builder()
				.oqmDbId(getTestDb())
						.imageId("foo")
						.vector(new float[0])
						.imageRevision(1)
				.build()).getInsertedId().asObjectId().getValue();
		//log.debug("Added image: {}", image);
		//log.info("Testing initDb");
		this.resnetProvider.synchronizeVectors();

		//TODO:: Check if id is present or not after initVectors allegedly deletes
		assertEquals(0, this.resnetVectorRepository.getTypedCollection().countDocuments(Filters.eq("_id", id)));
		//log.info("Finished initDb");
	}

	@AfterEach
	public void clearVectors(
			TestInfo testInfo
	) {
		log.info("Running after method for test {}", testInfo.getDisplayName());

		this.resnetVectorRepository.deleteAll();

		assertEquals(0, this.resnetVectorRepository.getTypedCollection().countDocuments());

		log.info("Completed after step.");
	}


	@Test
	public void testInitDBCreateFromCreateMessage() throws IOException, InterruptedException {
		setupOqmDb(getTestDb());
		awaitProcessing(Duration.ofMinutes(5));

		String newImageId;

		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
			Path path = stream
							.filter(Files::isRegularFile)
							.findFirst().get();
			try (
				InputStream is = Files.newInputStream(path);
			) {
				ObjectNode image = this.getOqmCoreApiClientService().imageAdd(
					this.getServiceAccountService().getAuthString(),
					getTestDb(),
					FileUploadBody.builder()
						.fileName(path.getFileName().toString())
						.file(is)
						.description("Test Image")
						.source("testFiles")
						.build()
				).await().indefinitely();
				newImageId = image.get("id").asText();
			}
			log.info("Added image: {}", newImageId);
		}

		assertTimeoutPreemptively(
			Duration.ofSeconds(30),
			() -> {
				while(1 != this.resnetVectorRepository.getTypedCollection().countDocuments(Filters.eq("imageId", newImageId))){
					Thread.sleep(250);
				}
			}
		);
	}

	@Test
	public void testInitDBCreateFromUpdateMessage() throws IOException, InterruptedException {
		setupOqmDb(getTestDb());
		awaitProcessing(Duration.ofMinutes(5));

		String newImageId;

		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
			Path path = stream
							.filter(Files::isRegularFile)
							.findFirst().get();
			try (
				InputStream is = Files.newInputStream(path);
			) {
				ObjectNode image = this.getOqmCoreApiClientService().imageAdd(
					this.getServiceAccountService().getAuthString(),
					getTestDb(),
					FileUploadBody.builder()
						.fileName(path.getFileName().toString())
						.file(is)
						.description("Test Image")
						.source("testFiles")
						.build()
				).await().indefinitely();
				newImageId = image.get("id").asText();
			}
			log.info("Added image: {}", newImageId);
		}

		assertTimeoutPreemptively(
			Duration.ofSeconds(30),
			() -> {
				while(1 != this.resnetVectorRepository.getTypedCollection().countDocuments(Filters.eq("imageId", newImageId))){
					Thread.sleep(250);
				}
			}
		);


		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
			Path path = stream
							.filter(Files::isRegularFile)
							.findFirst().get();
			try (
				InputStream is = Files.newInputStream(path);
			) {
				this.getOqmCoreApiClientService().imageUpdateFile(
					this.getServiceAccountService().getAuthString(),
					getTestDb(),
					newImageId,
					FileUploadBody.builder()
						.fileName(path.getFileName().toString())
						.file(is)
						.description("Test Image")
						.source("testFiles")
						.build()
				).await().indefinitely();
			}
			log.info("Updated image: {}", newImageId);
		}

		assertTimeoutPreemptively(
			Duration.ofSeconds(30),
			() -> {
				while(2 != this.resnetVectorRepository.getTypedCollection().countDocuments(Filters.eq("imageId", newImageId))){
					Thread.sleep(250);
				}
			}
		);
	}

//	@Test //TODO:: core api client missing image remove method
//	public void testInitDBCreateFromDeleteMessage() throws IOException, InterruptedException {
//		this.setupOqmDb(getTestDb());
//		Thread.sleep(20_000);//TODO:: better way to wait for db init
//
//		String newImageId;
//
//		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
//			Path path = stream
//							.filter(Files::isRegularFile)
//							.findFirst().get();
//			try (
//				InputStream is = Files.newInputStream(path);
//			) {
//				ObjectNode image = this.getOqmCoreApiClientService().imageAdd(
//					this.getServiceAccountService().getAuthString(),
//					getTestDb(),
//					FileUploadBody.builder()
//						.fileName(path.getFileName().toString())
//						.file(is)
//						.description("Test Image")
//						.source("testFiles")
//						.build()
//				).await().indefinitely();
//				newImageId = image.get("id").asText();
//			}
//			log.info("Added image: {}", newImageId);
//		}
//
//		assertTimeout(
//			Duration.ofSeconds(10),
//			() -> {
//				while(1 != this.resnetVectorService.getTypedCollection().countDocuments(Filters.eq("imageId", newImageId))){
//					Thread.sleep(250);
//				}
//			}
//		);
//
//
//		try (Stream<Path> stream = Files.list(Paths.get(TEST_IMG_DIR))) {
//			Path path = stream
//							.filter(Files::isRegularFile)
//							.findFirst().get();
//			try (
//				InputStream is = Files.newInputStream(path);
//			) {
//				this.getOqmCoreApiClientService().a(
//					this.getServiceAccountService().getAuthString(),
//					getTestDb(),
//					newImageId,
//					FileUploadBody.builder()
//						.fileName(path.getFileName().toString())
//						.file(is)
//						.description("Test Image")
//						.source("testFiles")
//						.build()
//				).await().indefinitely();
//			}
//			log.info("Updated image: {}", newImageId);
//		}
//
//		assertTimeout(
//			Duration.ofSeconds(10),
//			() -> {
//				while(0 != this.resnetVectorService.getTypedCollection().countDocuments(Filters.eq("imageId", newImageId))){
//					Thread.sleep(250);
//				}
//			}
//		);
//	}
}
