package tech.ebp.oqm.core.baseStation.service.plugin.imageSearch;

import io.quarkus.rest.client.reactive.QuarkusRestClientBuilder;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import tech.ebp.oqm.core.baseStation.service.plugin.extItemSearch.ExternalItemSearchPluginClient;

import java.net.MalformedURLException;
import java.net.URL;

@Slf4j
@Named("ImageSearchPluginService")
@ApplicationScoped
public class ImageSearchPluginService {

	@ConfigProperty(name = "quarkus.rest-client.imageSearch.url", defaultValue = "")
	String imgSearchUrl;

	@Getter
	ImageSearchPluginClient imageSearchPluginClient;

	@PostConstruct
	public void setup() throws MalformedURLException {
		if(!this.enabled()){
			log.info("Image search plugin NOT configured.");
		} else {
			log.info("Image search plugin configured.");
			this.imageSearchPluginClient = QuarkusRestClientBuilder.newBuilder()
				.baseUrl(new URL(this.imgSearchUrl))
				.build(ImageSearchPluginClient.class);
		}
	}

	public boolean enabled(){
		return this.imgSearchUrl != null && !this.imgSearchUrl.isBlank();
	}

}
