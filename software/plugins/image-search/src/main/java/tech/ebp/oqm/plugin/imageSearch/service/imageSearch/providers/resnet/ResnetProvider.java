package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.opentelemetry.instrumentation.annotations.WithSpan;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.ObservesAsync;
import jakarta.inject.Inject;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.time.StopWatch;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.sso.KcClientAuthService;
import tech.ebp.oqm.plugin.imageSearch.config.ImageSearchConfig;
import tech.ebp.oqm.plugin.imageSearch.model.Model;
import tech.ebp.oqm.plugin.imageSearch.model.SynchronizeEvent;
import tech.ebp.oqm.plugin.imageSearch.model.exception.ImageProcessFailedException;
import tech.ebp.oqm.plugin.imageSearch.model.resnet.ImageVector;
import tech.ebp.oqm.plugin.imageSearch.model.search.results.ImageFinding;
import tech.ebp.oqm.plugin.imageSearch.model.search.ImageSearch;
import tech.ebp.oqm.plugin.imageSearch.model.search.results.SearchResults;
import tech.ebp.oqm.plugin.imageSearch.service.ImageToItemCache;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.ImageSearchProvider;

import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicInteger;

@Slf4j
@ApplicationScoped
public class ResnetProvider extends ImageSearchProvider {

	@Getter(AccessLevel.PRIVATE)
	@Inject
	ResnetDataProcessor resnetDataProcessor;

	@Inject
	ResnetVectorRepository resnetVectorRepository;

	@Inject
	ImageToItemCache imageToItemCache;

	@RestClient
	OqmCoreApiClientService oqmCoreApiClientService;

	@Inject
	KcClientAuthService serviceAccountService;

	@Getter(AccessLevel.PROTECTED)
	AtomicInteger isProcessingCount = new AtomicInteger(0);

	@Getter(AccessLevel.PROTECTED)
	Instant lastProcess;

	@Getter(AccessLevel.PROTECTED)
	boolean synchronizingVectors = false;

	@Inject
	@Getter(AccessLevel.PRIVATE)
	ImageSearchConfig imageSearchConfig;

	@Override
	public boolean isProcessing() {
		boolean processing = this.getIsProcessingCount().get() > 0 ||
			(
				this.getLastProcess() != null &&
					Duration.between(this.getLastProcess(), Instant.now()).getSeconds() < 5
			);

		return processing || this.isSynchronizingVectors();
	}


	private void processImage(String oqmDbId, String imageId, int imageRevision) {
		log.info("Processing revision {} of image {} from db {}", imageRevision, imageId, oqmDbId);
		this.getIsProcessingCount().incrementAndGet();
		try {
			this.lastProcess = Instant.now();

			//check if already processed, skip if exists
			if (this.resnetVectorRepository.vectorExists(oqmDbId, imageId, imageRevision)) {
				log.info("Image {} already processed, skipping.", imageId);
				return;
			}

			try (
				InputStream is = (InputStream) this.oqmCoreApiClientService.imageGetRevisionData(this.serviceAccountService.getAuthString(), oqmDbId, imageId, imageRevision + "")
					.await()
					.indefinitely()
					.getEntity()
			) {
				ImageVector.ImageVectorBuilder builder = ImageVector.builder();

				builder.oqmDbId(oqmDbId);
				builder.imageId(imageId);
				builder.imageRevision(imageRevision);
				builder.vector(this.resnetDataProcessor.generateImageFeatureVector(is));

				this.resnetVectorRepository.addVector(builder.build());
			} catch (IOException e) {
				throw new RuntimeException(e);
			}
		} finally {
			this.lastProcess = Instant.now();
			this.getIsProcessingCount().decrementAndGet();
		}
	}


	private void processImage(String oqmDbId, ObjectNode imageMetadata) {
		String imageId = imageMetadata.get("id").asText();
		int numRevisions = imageMetadata.get("numRevisions").asInt();
		boolean flagValue = this.getImageSearchConfig().getProcessFlagValue(imageMetadata);

		if (!flagValue) {
			log.info("Skipping processing image {}; processing flag resolved to false.", imageId);
			return;
		}

		log.info("Processing image: {}, # revisions: {}", imageId, numRevisions);

		for (int i = 1; i <= numRevisions; i++) {
			this.processImage(oqmDbId, imageId, i);
		}
	}

	public void processImage(String oqmDatabase, String imageId) {
		this.processImage(
			oqmDatabase,
			this.oqmCoreApiClientService.imageGet(this.serviceAccountService.getAuthString(), oqmDatabase, imageId).await().indefinitely()
		);
	}

	public synchronized long cull() {
		log.info("Culling image vectors which are no longer needed.");
		long output = 0;
		Iterator<ImageVector> allVec = this.resnetVectorRepository.getAllVectors();
		while (allVec.hasNext()) {
			ImageVector imageVector = allVec.next();
			String imageID = imageVector.getImageId();
			String db = imageVector.getOqmDbId();

			ObjectNode imageData = this.oqmCoreApiClientService
				.imageGet(
					this.serviceAccountService.getAuthString(), db, imageID)
				.onFailure()
				.recoverWithItem((Throwable e) -> {
					log.warn("Failed to get image data in deleted check: ", e);
					return null;// TODO:: check which error is being thrown, ensure dbdeleted exception
				})
				.await().indefinitely();
			if (imageData == null || !this.getImageSearchConfig().getProcessFlagValue(imageData)) {
				this.resnetVectorRepository.deleteVector(imageVector);
				output++;
			}
		}
		log.info("Done culling image vectors which are no longer needed.");
		return output;
	}

	/**
	 * Scans through the OQM databases for any images not yet processed into vectors. Deletes vectors that are orphaned from images that have been deleted.
	 */
	@WithSpan
	public synchronized void synchronizeVectors(boolean clearExisting) {
		this.synchronizingVectors = true;
		log.info("Processing images in all databases.");
		try {
			if(clearExisting){
				log.info("CLEARING all existent vectors.");
				this.resnetVectorRepository.deleteAll();
			}

			ArrayNode dbList = this.oqmCoreApiClientService.manageDbList(this.serviceAccountService.getAuthString()).await().indefinitely();
			for (JsonNode db : dbList) {
				tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.searchObjects.ImageSearch imageSearch = tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.searchObjects.ImageSearch.builder()
					.pageNum(1)
					.pageSize(100)
					.build();
				String curOqmDbId = db.get("id").asText();
				ObjectNode results;

				log.info("Processing images database: {}/{}", db.get("name").asText(), curOqmDbId);

				try {
					do {
						results = this.oqmCoreApiClientService.imageSearch(this.serviceAccountService.getAuthString(), curOqmDbId, imageSearch).await().indefinitely();

						log.debug("Retrieved new page of results");

						for (JsonNode curImageResult : results.get("results")) {
							try {
								this.processImage(curOqmDbId, (ObjectNode) curImageResult);
							} catch (ImageProcessFailedException e) {
								log.warn("FAILED to process image during synchronization: {}", curImageResult.get("id").asText());
							}
						}

						imageSearch.setPageNum(imageSearch.getPageNum() + 1);
					} while (results.get("hasPages").asBoolean() && !results.get("pagingCalculations").get("onLastPage").asBoolean());

				} catch (Exception e) {
					log.error("Error processing images database: {}", curOqmDbId, e);
					throw new RuntimeException("Error processing images database: " + curOqmDbId, e);
				}
			}

			//remove vectors not in oqm core db
			this.cull();
		} finally {
			this.synchronizingVectors = false;
		}
	}


	@WithSpan
	@Override
	public void search(ImageSearch query, SearchResults output) {
		log.info("Getting similarities for query");

		float[] queryFeatures;
		try {
			queryFeatures = this.getResnetDataProcessor().generateImageFeatureVector(query.file);
		} catch (IOException e) {
			throw new RuntimeException("Failed to get features for input file.", e);
		}

		log.info("Searching for vectors that match input.");
		StopWatch sw = StopWatch.createStarted();
		for (Iterator<ImageVector> it = this.resnetVectorRepository.getAllVectors(query.oqmDbIdOrName); it.hasNext(); ) {
			ImageVector curData = it.next();

			log.trace("Processing image comparison with image: {}", curData.getImageId());
			double simScore = this.getResnetDataProcessor().cosineSimilarity(queryFeatures, curData.getVector());

			if (!output.atOrAboveThreshold(simScore)) {
				continue;
			}

			for (String curItemId : this.imageToItemCache.getItemsForImage(query.oqmDbIdOrName, curData.getImageId())) {
				output.add(
					ImageFinding.builder()
						.model(Model.RESNET_v2)
						.itemId(curItemId)
						.imageId(curData.getImageId())
						.imageRevision(curData.getImageRevision())
						.score(simScore)
						.build()
				);
			}

			log.trace("Done processing image comparison with image: {}", curData.getImageId());
		}
		sw.stop();

		log.info("Done getting similarities for query. Took {}", sw.getDuration());
	}

	/**
	 * Handles an asynchronous call to synchronize resnet image vector data.
	 *
	 * @param ev the event to handle
	 */
	void handleAsyncSynchronizeRequest(@ObservesAsync SynchronizeEvent ev) {
		log.info("Got asynchronous request to synchronize resnet vector data.");
		this.synchronizeVectors(ev.isClearDb());
	}
}
