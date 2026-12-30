package tech.ebp.oqm.plugin.alertMessenger.service.alerts;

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
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.model.UserAlerts;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionType;
import tech.ebp.oqm.plugin.alertMessenger.service.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.service.ThrottleService;
import tech.ebp.oqm.plugin.alertMessenger.service.UserAlertsService;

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
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AlertHandlerTest {

	@Mock
	UserAlertsService userAlertsService;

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

	private UserAlerts createUserAlerts() {
		UserAlerts userAlerts = new UserAlerts();
		userAlerts.setEnabled(true);
		userAlerts.setDatabaseId("database");
		userAlerts.setObjectTypes(Set.of(ObjectType.Image));
		userAlerts.setEventTypes(Set.of(EventType.CREATE));
		userAlerts.setConnectionDetailIds(List.of(new ObjectId()));
		return userAlerts;
	}

	private UserAlerts throttledUserAlerts() {
		UserAlerts userAlerts = createUserAlerts();
		userAlerts.setThrottleTime(Duration.ofMinutes(5));
		return userAlerts;
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlert(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		List<ConnectionDetails> connections = List.of(connectionOf(type), connectionOf(type), connectionOf(type));
		UserAlerts userAlerts = createUserAlerts();
		when(userAlertsService.getEnabled()).thenReturn(List.of(userAlerts).iterator());
		when(userAlertsService.getConnectionDetails(userAlerts)).thenReturn(connections);
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);

		alertHandler.sendAlert(event);

		for (ConnectionDetails connection : connections) {
			verify(sender).send(connection, event);
			verify(connectionDetailsService).deleteLastError(connection);
		}
		verifyNoInteractions(throttleService);
		verifyNoMoreInteractions(connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertSenderThrowsSavesError(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		ConnectionDetails connection = connectionOf(type);
		UserAlerts userAlerts = createUserAlerts();
		when(userAlertsService.getEnabled()).thenReturn(List.of(userAlerts).iterator());
		when(userAlertsService.getConnectionDetails(userAlerts)).thenReturn(List.of(connection));
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);
		doThrow(new RuntimeException("exception")).when(sender).send(connection, event);

		alertHandler.sendAlert(event);

		verify(connectionDetailsService).updateLastError(connection, "exception");
		verify(connectionDetailsService, never()).deleteLastError(any());
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByDatabaseSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userAlertsService.getEnabled()).thenReturn(List.of(createUserAlerts()).iterator());

		alertHandler.sendAlert(message("differentDatabase", ObjectType.Image, EventType.CREATE));

		verify(userAlertsService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByEventTypeSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userAlertsService.getEnabled()).thenReturn(List.of(createUserAlerts()).iterator());

		alertHandler.sendAlert(message("database", ObjectType.Image, EventType.UPDATE));

		verify(userAlertsService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertFilteredByObjectTypeSendsNothing(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		when(userAlertsService.getEnabled()).thenReturn(List.of(createUserAlerts()).iterator());

		alertHandler.sendAlert(message("database", ObjectType.InventoryItem, EventType.CREATE));

		verify(userAlertsService, never()).getConnectionDetails(any());
		verify(sender, never()).send(any(), any());
		verifyNoInteractions(throttleService, connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendAlertThrottlesUserAlertsWithDelay(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		UserAlerts throttled = throttledUserAlerts();
		UserAlerts normal = createUserAlerts();
		ConnectionDetails connection = connectionOf(type);
		when(userAlertsService.getEnabled()).thenReturn(List.of(throttled, normal).iterator());
		when(userAlertsService.getConnectionDetails(normal)).thenReturn(List.of(connection));
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);

		alertHandler.sendAlert(event);

		verify(throttleService).throttle(throttled, event);
		verify(throttleService, never()).throttle(normal, event);
		verify(userAlertsService, never()).getConnectionDetails(throttled);
		verify(sender).send(connection, event);
		verify(connectionDetailsService).deleteLastError(connection);
		verifyNoMoreInteractions(connectionDetailsService);
	}

	@ParameterizedTest
	@EnumSource(ConnectionType.class)
	void sendMetrics(ConnectionType type) {
		AlertSender<ConnectionDetails> sender = senderFor(type);
		List<ConnectionDetails> connections = List.of(connectionOf(type), connectionOf(type), connectionOf(type));
		EventMetrics metrics = EventMetrics.builder()
			.userAlertsId(new ObjectId())
			.sendTime(Instant.now())
			.eventCountsByDatabaseId(
				Map.of("database", Map.of("CREATE", 1, "UPDATE", 2))
			)
			.build();

		for (ConnectionDetails connection : connections) {
			alertHandler.sendMetrics(connection, metrics);

			verify(sender).sendMetrics(connection, metrics);
			verify(connectionDetailsService).deleteLastError(connection);
		}
		verifyNoMoreInteractions(connectionDetailsService);
	}

	@Test
	void sendMetricsWithoutSender() {
		EventMetrics metrics = EventMetrics.builder()
			.userAlertsId(new ObjectId())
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
			.userAlertsId(new ObjectId())
			.sendTime(Instant.now())
			.eventCountsByDatabaseId(
				Map.of("database", Map.of("CREATE", 1, "UPDATE", 2))
			)
			.build();
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(0), metrics);
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(1), metrics);
		doThrow(new RuntimeException("exception")).when(sender).sendMetrics(connections.get(2), metrics);

		for (ConnectionDetails connection : connections) {
			alertHandler.sendMetrics(connection, metrics);

			verify(connectionDetailsService).updateLastError(connection, "exception");
		}
		verify(connectionDetailsService, never()).deleteLastError(any());
	}
}
