package tech.ebp.oqm.plugin.alertMessenger.interfaces;

import io.quarkus.test.common.http.TestHTTPEndpoint;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import org.junit.jupiter.api.Test;
import tech.ebp.oqm.plugin.alertMessenger.testResources.RunningServerTest;

import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;

@QuarkusTest
@TestHTTPEndpoint(UserAlertsInterface.class)
class UserAlertsInterfaceTest extends RunningServerTest {

	@Test
	void testUserAlertsLifecycle() {
		String id = as(owner)
			.contentType(ContentType.JSON)
			.body(userAlertsRequest("Weekly alerts", true, List.of("CREATE", "UPDATE")))
		.when()
			.post()
		.then()
			.statusCode(200)
			.body("name", equalTo("Weekly alerts"))
			.body("userId", equalTo(owner.id()))
			.body("enabled", equalTo(true))
			.extract().path("id");

		as(owner)
			.pathParam("id", id)
		.when()
			.get("/{id}")
		.then()
			.statusCode(200)
			.body("name", equalTo("Weekly alerts"))
			.body("userId", equalTo(owner.id()));

		asOtherUser()
		.when()
			.get()
		.then()
			.statusCode(200)
			.body("$", empty());

		as(owner)
			.contentType(ContentType.JSON)
			.pathParam("id", id)
			.body(userAlertsRequest("Updated alerts", false, List.of("DELETE")))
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
			.body("name", contains("Updated alerts"))
			.body("enabled", contains(false))
			.body("[0].eventTypes", contains("DELETE"));

		as(owner)
			.pathParam("id", id)
		.when()
			.delete("/{id}")
		.then()
			.statusCode(204);

		as(owner)
		.when()
			.get()
		.then()
			.statusCode(200)
			.body("$", empty());
	}

	@Test
	void testCreateRequiresConnectionIds() {
		as(owner)
			.contentType(ContentType.JSON)
			.body(Map.of(
				"name", "Missing connections",
				"throttleTime", "PT0S",
				"objectTypes", List.of("InventoryItem"),
				"eventTypes", List.of("CREATE")
			))
		.when()
			.post()
		.then()
			.statusCode(400);
	}

	private Map<String, Object> userAlertsRequest(String name, boolean enabled, List<String> eventTypes) {
		return Map.of(
			"name", name,
			"userId", "client-supplied-user",
			"enabled", enabled,
			"databaseId", "main",
			"throttleTime", "PT0S",
			"objectTypes", List.of("InventoryItem"),
			"eventTypes", eventTypes,
			"connectionDetailIds", List.of()
		);
	}
}
