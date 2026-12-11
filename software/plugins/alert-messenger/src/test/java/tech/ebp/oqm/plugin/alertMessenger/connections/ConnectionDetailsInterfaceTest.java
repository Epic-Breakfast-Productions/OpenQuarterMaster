package tech.ebp.oqm.plugin.alertMessenger.connections;

import io.quarkus.mongodb.panache.PanacheQuery;
import io.quarkus.test.InjectMock;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.smallrye.mutiny.Uni;
import jakarta.inject.Inject;
import org.bson.types.ObjectId;
import org.eclipse.microprofile.rest.client.inject.RestClient;
import org.hamcrest.Matchers;
import org.mockito.ArgumentCaptor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.sso.KcClientAuthService;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.OqmCoreApiClientService;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.restClient.models.InteractingEntity;
import tech.ebp.oqm.plugin.alertMessenger.utils.ConnectionType;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@QuarkusTest
class ConnectionDetailsInterfaceTest {

	private static final String USER_ID = "test-user";

	@Inject
	KcClientAuthService keycloakAuthService;

	@InjectMock
	ConnectionDetailsRepository repository;

	@InjectMock
	@RestClient
	OqmCoreApiClientService coreApiClient;

	/**
		creates a ConnectionDetails object based on the type and name, with some default values for testing purposes.
		in case of expanding to other connection types, you must add more cases to the switch statement.
	*/
	private ConnectionDetails connection(ConnectionType type, String name) {
		ConnectionDetails connection = switch (type) {
			case EMAIL -> new EmailConnection();
			case SLACK -> new SlackConnection("https://hooks.slack.com/services/test");
			case DISCORD -> new DiscordConnection("https://discord.com/api/webhooks/test");
		};
		connection.setUserId(USER_ID);
		connection.setName(name);
		if (connection instanceof EmailConnection email) {
			email.setDestinations(Set.of("test@oqm.com"));
			email.setCc(Set.of());
			email.setBcc(Set.of());
		}
		return connection;
	}

	private String connectionJson(ConnectionType type, String name) {
		String common = "\"type\":\"" + type.name() + "\",\"name\":\"" + name + "\",\"description\":\"Receives inventory alerts\"";
		return switch (type) {
			case EMAIL -> "{" + common + ",\"destinations\":[\"test@oqm.com\"],\"cc\":[],\"bcc\":[]}";
			case SLACK -> "{" + common + ",\"webhookUrl\":\"https://hooks.slack.com/services/test\"}";
			case DISCORD -> "{" + common + ",\"webhookUrl\":\"https://discord.com/api/webhooks/test\"}";
		};
	}

	@Test
	void getAll() {
		this.mockCurrentUser();
		PanacheQuery query = mock(PanacheQuery.class);
		when(repository.findAllPagedByUserId(USER_ID, 0, 20))
			.thenReturn(query);
		when(query.list()).thenReturn(List.of());

		given()
			.header("Authorization", authHeader())
			.accept(ContentType.JSON)
			.when()
			.get("/api/connection-details")
			.then()
			.statusCode(200)
			.contentType(ContentType.JSON)
			.body("size()", Matchers.is(0));

		verify(coreApiClient).interactingEntityGetSelf(authHeader());
		verify(repository).findAllPagedByUserId(USER_ID, 0, 20);
	}

	@Test
	void getAllWithoutAuth() {
		given()
			.redirects().follow(false)
			.accept(ContentType.JSON)
			.when()
			.get("/api/connection-details")
			.then()
			.statusCode(302);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void create(ConnectionType type) {
		this.mockCurrentUser();
		doAnswer(invocation -> {
			ConnectionDetails saved = invocation.getArgument(0);
			saved.id = new ObjectId();
			return null;
		}).when(repository).persist(any(ConnectionDetails.class));

		given()
			.header("Authorization", authHeader())
			.contentType(ContentType.JSON)
			.body(connectionJson(type, "some connection"))
		.when()
			.post("/api/connection-details")
		.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo("some connection"))
			.body("userId", equalTo(USER_ID));

		verify(repository).persist(any(ConnectionDetails.class));
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void createIgnoresUserIdFromRequest(ConnectionType type) {
		this.mockCurrentUser();
		doAnswer(invocation -> {
			ConnectionDetails saved = invocation.getArgument(0);
			saved.id = new ObjectId();
			return null;
		}).when(repository).persist(any(ConnectionDetails.class));

		given()
			.header("Authorization", authHeader())
			.contentType(ContentType.JSON)
			.body(connectionJson(type, "some connection").replace("{", "{\"userId\":\"random-string\","))
			.when()
			.post("/api/connection-details")
			.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo("some connection"))
			.body("userId", equalTo(USER_ID));

		verify(repository).persist(any(ConnectionDetails.class));
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void getById(ConnectionType type) {
		this.mockCurrentUser();
		String id = new ObjectId().toHexString();
		ConnectionDetails connection = this.connection(type, "some connection");
		when(repository.findByObjectId(id)).thenReturn(Optional.of(connection));

		given()
			.header("Authorization", authHeader())
			.accept(ContentType.JSON)
			.pathParam("id", id)
		.when()
			.get("/api/connection-details/{id}")
		.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo("some connection"))
			.body("userId", equalTo(USER_ID));

		verify(repository).findByObjectId(id);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void update(ConnectionType type) {
		this.mockCurrentUser();
		String id = new ObjectId().toHexString();
		ConnectionDetails existing = this.connection(type, "Old name");
		existing.id = new ObjectId(id);
		when(repository.findByObjectId(id)).thenReturn(Optional.of(existing));

		given()
			.header("Authorization", authHeader())
			.contentType(ContentType.JSON)
			.pathParam("id", id)
			.body(connectionJson(type, "New name"))
		.when()
			.put("/api/connection-details/{id}")
		.then()
			.statusCode(200)
			.body("type", equalTo(type.name()))
			.body("name", equalTo("New name"))
			.body("userId", equalTo(USER_ID));

		ArgumentCaptor<ConnectionDetails> updatedCaptor = ArgumentCaptor.forClass(ConnectionDetails.class);
		verify(repository).update(updatedCaptor.capture());
		assertEquals(existing.id, updatedCaptor.getValue().id);
		assertEquals(USER_ID, updatedCaptor.getValue().getUserId());
		assertEquals("New name", updatedCaptor.getValue().getName());
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void updateConnectionOwnedByAnotherUser(ConnectionType type) {
		this.mockDifferentUser();
		String id = new ObjectId().toHexString();
		ConnectionDetails existing = this.connection(type, "Old name");
		existing.id = new ObjectId(id);
		when(repository.findByObjectId(id)).thenReturn(Optional.of(existing));

		given()
			.header("Authorization", authHeader())
			.contentType(ContentType.JSON)
			.pathParam("id", id)
			.body(connectionJson(type, "New name"))
			.when()
			.put("/api/connection-details/{id}")
			.then()
			.statusCode(404);

		verify(repository).findByObjectId(id);
		verify(repository, never()).update(any(ConnectionDetails.class));
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void delete(ConnectionType type) {
		this.mockCurrentUser();
		String id = new ObjectId().toHexString();
		ConnectionDetails existing = this.connection(type, "To delete");
		existing.id = new ObjectId(id);
		when(repository.findByObjectId(id)).thenReturn(Optional.of(existing));

		given()
			.header("Authorization", authHeader())
			.pathParam("id", id)
		.when()
			.delete("/api/connection-details/{id}")
		.then()
			.statusCode(204);

		verify(repository).delete(existing);
	}

	private void mockCurrentUser() {
		InteractingEntity entity = new InteractingEntity();
		entity.setId(USER_ID);
		when(coreApiClient.interactingEntityGetSelf(authHeader()))
			.thenReturn(Uni.createFrom().item(entity));
	}

	private void mockDifferentUser() {
		InteractingEntity entity = new InteractingEntity();
		entity.setId("different-user");
		when(coreApiClient.interactingEntityGetSelf(authHeader()))
			.thenReturn(Uni.createFrom().item(entity));
	}

	private String authHeader() {
		return keycloakAuthService.getAuthString();
	}
}
