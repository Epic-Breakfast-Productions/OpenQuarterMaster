package tech.ebp.oqm.plugin.imageSearch.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.smallrye.config.ConfigMapping;
import io.smallrye.config.WithDefault;
import tech.ebp.oqm.plugin.imageSearch.model.Model;

import java.util.List;
import java.util.Set;

@ConfigMapping(prefix = "image-search", namingStrategy = ConfigMapping.NamingStrategy.VERBATIM)
public interface ImageSearchConfig {

//	@WithDefault("false")
//	boolean onlyLatestRevision();
	DefaultsConfig defaults();

	interface DefaultsConfig {
		@WithDefault("RESNET_V2")
		Set<Model> models();
	}

	AttributeFlagConfig attributeFlag();

	interface AttributeFlagConfig {

		@WithDefault("oqm-plugin-image_search-process_image")
		String attribute();

		@WithDefault("true")
		boolean defaultValue();
	}

	public default boolean getProcessFlagValue(ObjectNode imageMetadata){
		JsonNode atts = imageMetadata.get("attributes");

		if(atts.has(this.attributeFlag().attribute())){
			return atts.get(this.attributeFlag().attribute()).asBoolean();
		}

		return this.attributeFlag().defaultValue();
	}
}
