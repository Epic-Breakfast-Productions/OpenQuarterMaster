package tech.ebp.oqm.plugin.imageSearch.config;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.smallrye.config.ConfigMapping;
import io.smallrye.config.WithDefault;

@ConfigMapping(prefix = "image-processing", namingStrategy = ConfigMapping.NamingStrategy.VERBATIM)
public interface ImageProcessingConfig {

//	@WithDefault("false")
//	boolean onlyLatestRevision();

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
