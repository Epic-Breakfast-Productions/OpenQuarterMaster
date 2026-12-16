package tech.ebp.oqm.lib.core.api.quarkus.runtime.dataHelpers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import io.quarkus.scheduler.Scheduled;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.Constants;

import java.util.concurrent.locks.ReentrantLock;

/**
 * Service to cache oqm db entries.
 * <p>
 * Maybe move to core api extension?
 */
@Named("OqmDatabaseService")
@Slf4j
@ApplicationScoped
public class OqmDatabaseService extends DataHelperService {

	private final ReentrantLock mutex = new ReentrantLock();
	private ArrayNode dbs = null;
	private boolean enabled = false;

	@PostConstruct
	public void setup() {
		if (!oidcSetup()) {
			log.info("No OIDC creds. Disabled.");
			return;
		}
		this.enabled = true;


		this.refreshCache();
	}

	//TODO:: instead of this, watch for message? Both?
	@Scheduled(every = "{" + Constants.CONFIG_ROOT_NAME + ".caching.oqmDatabase.refreshFrequencyEvery}")
	public void refreshCache() {
		if (!enabled) {
			return;
		}
		log.info("Refreshing cache of OQM databases.");
		ArrayNode newCacheData = this.oqmCoreApiClientService.manageDbList(this.serviceAccountService.getAuthString()).await().indefinitely();
		log.debug("Got new cache of databases: {}", newCacheData);
		try {
			this.mutex.lock();
			this.dbs = newCacheData;
		} finally {
			this.mutex.unlock();
		}
	}

	/**
	 * Gets the cached list of OQM databases.
	 * @return the cached list of OQM databases.
	 */
	public ArrayNode getDatabases() {
		log.info("Getting cached OQM databases.");
		try {
			this.mutex.lock();
			return this.dbs;
		} finally {
			this.mutex.unlock();
		}
	}

	/**
	 * Given an oqm db id or name, returns just the id
	 *
	 * @param oqmDbIdOrName The oqm db id or name
	 * @return The oqm db id. The same value given if nnot
	 */
	public String getNormalizedOqmId(String oqmDbIdOrName, boolean exceptIfNotFound) {
		ArrayNode dbs = this.getDatabases();

		for (JsonNode curDb : dbs) {
			String curDbId = curDb.get("id").asText();
			String curDbName = curDb.get("name").asText();

			if (
				curDbName.equals(oqmDbIdOrName) ||
					curDbId.equals(oqmDbIdOrName)
			) {
				return curDbId;
			}
		}

		if(exceptIfNotFound){
			throw new IllegalArgumentException("OQM DB Not recognized: " + oqmDbIdOrName);
		}

		return oqmDbIdOrName;
	}
}
