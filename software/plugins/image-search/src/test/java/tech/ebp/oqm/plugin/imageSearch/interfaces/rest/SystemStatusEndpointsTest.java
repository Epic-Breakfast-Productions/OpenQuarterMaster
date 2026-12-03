package tech.ebp.oqm.plugin.imageSearch.interfaces.rest;

import io.quarkus.test.common.http.TestHTTPEndpoint;
import io.quarkus.test.junit.QuarkusTest;
import lombok.extern.slf4j.Slf4j;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;
import tech.ebp.oqm.plugin.imageSearch.model.SystemStatus;
import tech.ebp.oqm.plugin.imageSearch.testResources.testClasses.RunningServerTest;

import java.io.IOException;
import java.time.Duration;

import static io.restassured.RestAssured.given;
import static org.jboss.resteasy.reactive.RestResponse.StatusCode.ACCEPTED;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

/**
 * Disabled as initialization fails, unsure why
 */
@Slf4j
@QuarkusTest
@TestHTTPEndpoint(SystemStatusEndpoints.class)
class SystemStatusEndpointsTest extends RunningServerTest {

	public SystemStatusEndpointsTest(){
		super(false);
	}

	@BeforeAll
	public static void setup(){
		awaitProcessing();
	}

	@AfterAll
	public static void tearDown(){
		cleanUp();
	}

	@Test
	public void getSystemStatusNotProcessing() {
		SystemStatus status = given()
			.when()
			.auth().oauth2(TestAuthHelper.getAuthToken())
			.get()
			.then()
			.statusCode(200)
			.extract().as(SystemStatus.class);

		assertFalse(status.isProcessing());
	}

	@Test
	public void getSystemStatusProcessing() {
		setupOqmDb(getTestDb());

		assertTimeoutPreemptively(
			Duration.ofSeconds(5),
			() -> {
				SystemStatus status = null;
				do {
					try {
						status = given()
							.when()
							.auth().oauth2(TestAuthHelper.getAuthToken())
							.get()
							.then()
							.statusCode(200)
							.extract().as(SystemStatus.class);
					} catch (Exception e){
						//nothing to do
					}
				} while(status == null || !status.isProcessing());
			}
		);

		awaitProcessing();
	}

}
