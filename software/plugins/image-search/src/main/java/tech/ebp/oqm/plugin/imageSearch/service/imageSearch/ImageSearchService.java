package tech.ebp.oqm.plugin.imageSearch.service.imageSearch;

import io.opentelemetry.instrumentation.annotations.WithSpan;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.Validation;
import jakarta.validation.ValidationException;
import jakarta.ws.rs.BadRequestException;
import lombok.extern.slf4j.Slf4j;

import java.io.IOException;
import java.util.*;

import tech.ebp.oqm.lib.core.api.quarkus.runtime.dataHelpers.OqmDatabaseService;
import tech.ebp.oqm.plugin.imageSearch.config.ImageSearchConfig;
import tech.ebp.oqm.plugin.imageSearch.model.Model;
import tech.ebp.oqm.plugin.imageSearch.model.search.ImageSearch;
import tech.ebp.oqm.plugin.imageSearch.model.search.results.SearchResults;
import tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet.ResnetProvider;

/**
 * Handles searching for images inside an oqm database.
 */
@Slf4j
@ApplicationScoped
public class ImageSearchService {

	@Inject
	OqmDatabaseService databaseService;

	@Inject
	ResnetProvider resnetProvider;

	@Inject
	ImageSearchConfig imageSearchConfig;

	@PostConstruct
	void validateConfig(){
		if(this.imageSearchConfig.defaults().models().isEmpty()){
			throw new IllegalStateException("Default Models (image-search.defaults.models) cannot be null or empty.");
		}
	}

	/**
	 * Searches for an image based on the query.
	 * @param query
	 * @return
	 */
	@WithSpan
	public SearchResults search(ImageSearch query) throws IOException {
		log.info("Searching for query: {}", query);

		try {
			query.oqmDbIdOrName = databaseService.getNormalizedOqmId(query.oqmDbIdOrName, true);
		} catch (IllegalArgumentException e) {
			throw new BadRequestException("Invalid database given: " + e.getMessage(), e);
		}

		SearchResults output = new SearchResults(query);

		Set<Model> modelsToRun = query.models;

		if(modelsToRun.isEmpty()){
			modelsToRun = this.imageSearchConfig.defaults().models();
			log.info("No models explicitly specified. Running default(s): {}", modelsToRun);
			;
		}

		if(modelsToRun.contains(Model.RESNET_v2)) {
			this.resnetProvider.search(query, output);
		}

		return output;
	}
}
