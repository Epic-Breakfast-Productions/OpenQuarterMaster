package tech.ebp.oqm.plugin.alertMessenger.connections;

import io.quarkus.test.common.http.TestHTTPEndpoint;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import tech.ebp.oqm.plugin.alertMessenger.testResources.RunningServerTest;
import tech.ebp.oqm.plugin.alertMessenger.utils.ConnectionType;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.nullValue;

@QuarkusTest
@TestHTTPEndpoint(ConnectionDetailsInterface.class)
class ConnectionDetailsInterfaceTest extends RunningServerTest {

	private String createdConnectionId;

	@AfterEach
	void cleanUpConnection() {
		if (createdConnectionId != null) {
			deleteConnection(createdConnectionId);
		}
	}

	@Test
	void testListWithoutAuthenticationRedirectsToLogin() {
		given()
			.redirects().follow(false)
		.when()
			.get()
		.then()
			.statusCode(302);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void testConnectionLifecycle(ConnectionType type) {
		String id = createConnection(type, "Inventory alerts");

		as(owner)
			.pathParam("id", id)
		.when()
			.get("/{id}")
		.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo("Inventory alerts"))
			.body("userId", equalTo(owner.id()))
			.body("webhookUrl", nullValue());

		as(owner)
			.contentType(ContentType.JSON)
			.pathParam("id", id)
			.body(connection(type, "Updated alerts"))
		.when()
			.put("/{id}")
		.then()
			.statusCode(200)
			.body("id", equalTo(id))
			.body("userId", equalTo(owner.id()));

		as(owner)
		.when()
			.get()
		.then()
			.statusCode(200)
			.body("id", contains(id))
			.body("name", contains("Updated alerts"));

		deleteConnection(id);

		as(owner)
			.pathParam("id", id)
		.when()
			.get("/{id}")
		.then()
			.statusCode(404);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void testOtherUserCannotListOrUpdateConnection(ConnectionType type) {
		String id = createConnection(type, "Owner alerts");

		asOtherUser()
		.when()
			.get()
		.then()
			.statusCode(200)
			.body("$", empty());

		asOtherUser()
			.contentType(ContentType.JSON)
			.pathParam("id", id)
			.body(connection(type, "Changed by another user"))
		.when()
			.put("/{id}")
		.then()
			.statusCode(404);

		as(owner)
			.pathParam("id", id)
		.when()
			.get("/{id}")
		.then()
			.statusCode(200)
			.body("name", equalTo("Owner alerts"));
	}

	private String createConnection(ConnectionType type, String name) {
		createdConnectionId = as(owner)
			.contentType(ContentType.JSON)
			.body(connection(type, name))
		.when()
			.post()
		.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo(name))
			.body("userId", equalTo(owner.id()))
			.body("webhookUrl", nullValue())
			.extract().path("id");
		return createdConnectionId;
	}

	private void deleteConnection(String id) {
		as(owner)
			.pathParam("id", id)
		.when()
			.delete("/{id}")
		.then()
			.statusCode(204);
		createdConnectionId = null;
	}

	private Map<String, Object> connection(ConnectionType type, String name) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("name", name);
		body.put("type", type.name());
		body.put("userId", "client-supplied-user");
		switch (type) {
			case EMAIL -> body.put("destinations", List.of("alerts@example.com"));
			case SLACK -> body.put("webhookUrl", "https://hooks.slack.com/services/test");
			case DISCORD -> body.put("webhookUrl", "https://discord.com/api/webhooks/test");
		}
		return body;
	}
}
