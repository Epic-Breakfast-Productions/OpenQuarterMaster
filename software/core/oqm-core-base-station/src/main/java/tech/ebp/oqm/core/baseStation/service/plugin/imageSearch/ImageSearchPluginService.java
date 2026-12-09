package tech.ebp.oqm.core.baseStation.service.plugin.imageSearch;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.rest.client.inject.RestClient;

@Slf4j
@Named("ImageSearchPluginService")
@ApplicationScoped
public class ImageSearchPluginService {

	@ConfigProperty(name = "quarkus.rest-client.imageSearch.url", defaultValue = "")
	String extSearchUrl;

	@Getter
	@RestClient
	ImageSearchPluginClient imageSearchPluginClient;

	public boolean enabled(){
		return this.extSearchUrl != null && !this.extSearchUrl.isBlank();
	}

}
