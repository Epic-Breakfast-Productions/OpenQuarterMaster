package tech.ebp.oqm.lib.core.api.quarkus.testSupport;

import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.eclipse.microprofile.config.ConfigProvider;

import java.util.Optional;

@NoArgsConstructor(access = AccessLevel.PRIVATE)
public final class CoreApiLibTestUtils {

	private static String lastCoreApiUrl = null;

	public static String getCoreApiBaseUri() {
		Optional<String> valOp = ConfigProvider.getConfig().getOptionalValue("oqm.core.api.baseUri", String.class);

		if(valOp.isPresent()){
			lastCoreApiUrl = valOp.get();
		}

		return lastCoreApiUrl;
	}

}
