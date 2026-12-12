package tech.ebp.oqm.plugin.alertMessenger.alerts;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventType;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.ObjectType;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferences;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferencesService;
import tech.ebp.oqm.plugin.alertMessenger.throttle.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.throttle.ThrottleService;
import tech.ebp.oqm.plugin.alertMessenger.utils.ConnectionType;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertHandlerTest {

	@Mock
	UserPreferencesService userPreferencesService;

	@Mock
	ConnectionDetailsService connectionDetailsService;

	@Mock
	ThrottleService throttleService;

	@InjectMocks
	AlertHandler alertHandler;

	private AlertSender<ConnectionDetails> senderFor(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = mock(AlertSender.class);
		when(sender.messageChannel()).thenReturn(type);
		alertHandler.senderInstances = List.of(sender);
		alertHandler.initializeSenders();
		return sender;
	}

	private ConnectionDetails connectionOf(ConnectionType type) {
		ConnectionDetails connection = mock(ConnectionDetails.class);
		when(connection.getType()).thenReturn(type);
		return connection;
	}

	private EventNotificationWrapper message(String database, ObjectType objectType, EventType eventType) {
		return new EventNotificationWrapper(database, "timestamp", objectType, eventType, "objectId",
			JsonNodeFactory.instance.objectNode());
	}

	private UserPreferences preference() {
		UserPreferences preferences = new UserPreferences();
		preferences.setEnabled(true);
		preferences.setDatabaseId("database");
		preferences.setObjectTypes(Set.of(ObjectType.Image));
		preferences.setEventTypes(Set.of(EventType.CREATE));
		preferences.setConnectionDetailIds(List.of(new ObjectId()));
		return preferences;
	}

	private UserPreferences throttlePreference() {
		UserPreferences preferences = preference();
		preferences.setThrottleTime(Duration.ofMinutes(5));
		return preferences;
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlert(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		List<ConnectionDetails> connections = List.of(connectionOf(type), connectionOf(type), connectionOf(type));
		UserPreferences preferences = preference();
		when(userPreferencesService.getEnabled()).thenReturn(List.of(preferences).iterator());
		when(userPreferencesService.getConnectionDetails(preferences)).thenReturn(connections);
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);

		alertHandler.sendAlert(event);

		for (ConnectionDetails connection : connections) {
			verify(sender).send(connection, event);
		}
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertSenderThrowsSavesError(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		ConnectionDetails connection = connectionOf(type);
		UserPreferences preferences = preference();
		when(userPreferencesService.getEnabled()).thenReturn(List.of(preferences).iterator());
		when(userPreferencesService.getConnectionDetails(preferences)).thenReturn(List.of(connection));
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);
		doThrow(new RuntimeException("exception")).when(sender).send(connection, event);

		alertHandler.sendAlert(event);

		verify(connectionDetailsService).updateLastError(connection, "exception");
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByDatabaseSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userPreferencesService.getEnabled()).thenReturn(List.of(preference()).iterator());

		alertHandler.sendAlert(message("differentDatabase", ObjectType.Image, EventType.CREATE));

		verify(userPreferencesService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByEventTypeSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userPreferencesService.getEnabled()).thenReturn(List.of(preference()).iterator());

		alertHandler.sendAlert(message("database", ObjectType.Image, EventType.UPDATE));

		verify(userPreferencesService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByObjectTypeSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userPreferencesService.getEnabled()).thenReturn(List.of(preference()).iterator());

		alertHandler.sendAlert(message("database", ObjectType.InventoryItem, EventType.CREATE));

		verify(userPreferencesService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertThrottlesPreferencesWithThrottleSet(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		UserPreferences throttled = throttlePreference();
		UserPreferences normal = preference();
		ConnectionDetails connection = connectionOf(type);
		when(userPreferencesService.getEnabled()).thenReturn(List.of(throttled, normal).iterator());
		when(userPreferencesService.getConnectionDetails(normal)).thenReturn(List.of(connection));
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);

		alertHandler.sendAlert(event);

		verify(throttleService).throttle(throttled, event);
		verify(throttleService, never()).throttle(normal, event);
		verify(userPreferencesService, never()).getConnectionDetails(throttled);
		verify(sender).send(connection, event);
		verifyNoInteractions(connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendMetrics(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		List<ConnectionDetails> connections = List.of(connectionOf(type), connectionOf(type), connectionOf(type));
		EventMetrics metrics = EventMetrics.builder()
			.preferenceId(new ObjectId())
			.sendTime(Instant.now())
			.eventCountsByDatabaseId(
				Map.of("database", Map.of("CREATE", 1, "UPDATE", 2))
			)
			.build();

		for(ConnectionDetails connection : connections) {
			alertHandler.sendMetrics(connection, metrics);

			verify(sender).sendMetrics(connection, metrics);
			verifyNoInteractions(connectionDetailsService);
		}
	}

	@Test
	void sendMetricsWithoutSender() {
		EventMetrics metrics = EventMetrics.builder()
			.preferenceId(new ObjectId())
			.sendTime(Instant.now())
			.eventCountsByDatabaseId(
				Map.of("database", Map.of("CREATE", 1, "UPDATE", 2))
			)
			.build();
		ConnectionType[] types = ConnectionType.values();
		AlertSender<ConnectionDetails> sender = this.senderFor(types[0]);
		ConnectionDetails connectionDetails = this.connectionOf(types[1]);

		alertHandler.sendMetrics(connectionDetails, metrics);
		verify(sender, never()).sendMetrics(any(), any());
		verifyNoInteractions(connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendMetricsException(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		List<ConnectionDetails> connections = List.of(connectionOf(type), connectionOf(type), connectionOf(type));
		EventMetrics metrics = EventMetrics.builder()
			.preferenceId(new ObjectId())
			.sendTime(Instant.now())
			.eventCountsByDatabaseId(
				Map.of("database", Map.of("CREATE", 1, "UPDATE", 2))
			)
			.build();
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(0), metrics);
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(1), metrics);
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(2), metrics);

		for(ConnectionDetails connection : connections) {
			alertHandler.sendMetrics(connection, metrics);

			verify(connectionDetailsService).updateLastError(connection, "exception");
		}
	}
}
