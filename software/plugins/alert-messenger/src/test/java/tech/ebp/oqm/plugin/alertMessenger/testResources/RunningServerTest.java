package tech.ebp.oqm.plugin.alertMessenger.testResources;

import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
import org.eclipse.microprofile.config.Config;
import org.eclipse.microprofile.config.ConfigProvider;
import org.junit.jupiter.api.BeforeEach;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.CoreApiLibTestUtils;
import tech.ebp.oqm.lib.core.api.quarkus.testSupport.TestAuthHelper;

import static io.restassured.RestAssured.given;
import static tech.ebp.oqm.lib.core.api.quarkus.runtime.Constants.ROOT_API_ENDPOINT_V1;

public abstract class RunningServerTest {

	protected TestUser owner;

	@BeforeEach
	void resolveOwner() {
		String token = TestAuthHelper.getAuthToken();
		String ownerId = given()
			.basePath("")
			.auth().oauth2(token)
			.accept(ContentType.JSON)
		.when()
			.get(CoreApiLibTestUtils.getCoreApiBaseUri() + ROOT_API_ENDPOINT_V1 + "/interacting-entity/self")
		.then()
			.statusCode(200)
			.extract().path("id");
		owner = new TestUser(ownerId, token);
	}

	protected RequestSpecification asOtherUser() {
		Config config = ConfigProvider.getConfig();
		String token = given()
			.basePath("")
			.auth().preemptive().basic(
				config.getValue("quarkus.oidc.client-id", String.class),
				config.getValue("quarkus.oidc.credentials.secret", String.class)
			)
			.contentType(ContentType.URLENC)
			.formParam("grant_type", "password")
			.formParam("username", "other-user")
			.formParam("password", "alert-messenger-test-user")
		.when()
			.post(config.getValue("quarkus.oidc.auth-server-url", String.class) + "/protocol/openid-connect/token")
		.then()
			.statusCode(200)
			.extract().path("access_token");
		return given().auth().oauth2(token).accept(ContentType.JSON);
	}

	protected RequestSpecification as(TestUser user) {
		return given().auth().oauth2(user.accessToken()).accept(ContentType.JSON);
	}

	protected record TestUser(String id, String accessToken) {
	}
}
