package tech.ebp.oqm.plugin.imageSearch.interfaces.rest;

import io.quarkus.test.common.http.TestHTTPEndpoint;
import io.quarkus.test.junit.QuarkusTest;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;

import java.io.IOException;
import java.time.Duration;

import static io.restassured.RestAssured.given;
import static org.jboss.resteasy.reactive.RestResponse.StatusCode.ACCEPTED;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

@Slf4j
@QuarkusTest
@TestHTTPEndpoint(ModelManagementEndpoints.class)
class ModelManagementEndpointsTest extends RunningServerTest {

	public ModelManagementEndpointsTest() {
		super(false, true);
	}

	@BeforeAll
	public static void setUp() {
		log.info("Setting up for image search endpoints test.");
		setupOqmDbAndAwaitProcessing(getTestDb());
		log.info("DONE setting up for image search endpoints test.");
	}

	@AfterAll
	public static void tearDown() {
		cleanUp();
	}

	@Test
	public void testSynchronizeEndpoint() throws IOException {
		given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.get("synchronize")
			.then()
			.statusCode(ACCEPTED);


		assertTimeoutPreemptively(
			Duration.ofSeconds(5),
			() -> {
				try {
					while (!isProcessing()) {
						Thread.sleep(10);
					}
				} catch (Exception e) {
					//nothing to do
				}
			}
		);

		;
	}

}
