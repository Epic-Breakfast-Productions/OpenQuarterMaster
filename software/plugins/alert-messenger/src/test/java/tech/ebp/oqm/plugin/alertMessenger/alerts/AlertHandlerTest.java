package tech.ebp.oqm.plugin.alertMessenger.alerts;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventType;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.ObjectType;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.connections.DiscordConnection;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferences;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferencesService;
import tech.ebp.oqm.plugin.alertMessenger.throttle.ThrottleService;
import tech.ebp.oqm.plugin.alertMessenger.utils.ConnectionType;

import java.time.Duration;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class AlertHandlerTest {

	@Mock
	UserPreferencesService userPreferencesService;

	@Mock
	ConnectionDetailsService connectionDetailsService;

	@Mock
	ThrottleService throttleService;

	@Mock
	AlertSender<DiscordConnection> discordSender;

	@InjectMocks
	AlertHandler alertHandler;

	@BeforeEach
	void setUp() {
		when(discordSender.messageChannel()).thenReturn(ConnectionType.DISCORD);
		when(discordSender.messageChannel()).thenReturn(ConnectionType.DISCORD);
		alertHandler.senderInstances = List.of(discordSender);
		alertHandler.initializeSenders();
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
		UserPreferences preferences = new UserPreferences();
		preferences.setEnabled(true);
		preferences.setDatabaseId("database");
		preferences.setThrottleTime(Duration.ofMinutes(5));
		preferences.setObjectTypes(Set.of(ObjectType.Image));
		preferences.setEventTypes(Set.of(EventType.CREATE));
		preferences.setConnectionDetailIds(List.of(new ObjectId()));
		return preferences;
	}

	@Test
	void sendAlertTest() {
		UserPreferences first = preference();
		UserPreferences second = preference();
		UserPreferences third = preference();

		List<ConnectionDetails> firstConnections = List.of(
			new DiscordConnection("firstWebhookUrl1"),
			new DiscordConnection("firstWebhookUrl2"),
			new DiscordConnection("firstWebhookUrl3")
		);
		List<ConnectionDetails> secondConnections = List.of(
			new DiscordConnection("secondWebhookUrl1"),
			new DiscordConnection("secondWebhookUrl2"),
			new DiscordConnection("secondWebhookUrl3")
		);
		List<ConnectionDetails> thirdConnections = List.of(
			new DiscordConnection("thirdWebhookUrl1"),
			new DiscordConnection("thirdWebhookUrl2"),
			new DiscordConnection("thirdWebhookUrl3")
		);

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);
		when(userPreferencesService.getConnectionDetails(first)).thenReturn(firstConnections);
		when(userPreferencesService.getConnectionDetails(second)).thenReturn(secondConnections);
		when(userPreferencesService.getConnectionDetails(third)).thenReturn(thirdConnections);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"database",
			"timestamp",
			ObjectType.Image,
			EventType.CREATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		for (ConnectionDetails connection : firstConnections) {
			verify(discordSender).send((DiscordConnection) connection, message);
		}
		for (ConnectionDetails connection : secondConnections) {
			verify(discordSender).send((DiscordConnection) connection, message);
		}
		for(ConnectionDetails connection : thirdConnections) {
			verify(discordSender).send((DiscordConnection) connection, message);
		}
		verifyNoInteractions(throttleService);
		verifyNoInteractions(connectionDetailsService);
	}

	@Test
	void sendAlertFilterDatabaseTest() {
		UserPreferences first = preference();
		UserPreferences second = preference();
		UserPreferences third = preference();

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"differentDatabase",
			"timestamp",
			ObjectType.Image,
			EventType.CREATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(discordSender, never()).send(any(DiscordConnection.class), any(EventNotificationWrapper.class));
		verifyNoInteractions(throttleService);
		verifyNoInteractions(connectionDetailsService);
	}

	@Test
	void sendAlertFilterEventTypeTest() {
		UserPreferences first = preference();
		UserPreferences second = preference();
		UserPreferences third = preference();

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"database",
			"timestamp",
			ObjectType.Image,
			EventType.UPDATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(discordSender, never()).send(any(DiscordConnection.class), any(EventNotificationWrapper.class));
		verifyNoInteractions(throttleService);
		verifyNoInteractions(connectionDetailsService);
	}

	@Test
	void sendAlertFilterObjectTypeTest() {
		UserPreferences first = preference();
		UserPreferences second = preference();
		UserPreferences third = preference();

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"database",
			"timestamp",
			ObjectType.InventoryItem,
			EventType.CREATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(discordSender, never()).send(any(DiscordConnection.class), any(EventNotificationWrapper.class));
		verifyNoInteractions(throttleService);
		verifyNoInteractions(connectionDetailsService);
	}

	@Test
	void sendAlertFilterEverythingTest() {
		UserPreferences first = preference();
		UserPreferences second = preference();
		UserPreferences third = preference();

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"differentDatabase",
			"timestamp",
			ObjectType.InventoryItem,
			EventType.UPDATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(discordSender, never()).send(any(DiscordConnection.class), any(EventNotificationWrapper.class));
		verifyNoInteractions(throttleService);
		verifyNoInteractions(connectionDetailsService);
	}

	@Test
	void sendAlertDefaultAndThrottleTest() {
		UserPreferences first = throttlePreference();
		UserPreferences second = preference();
		UserPreferences third = throttlePreference();

		List<ConnectionDetails> secondConnections = List.of(
			new DiscordConnection("secondWebhookUrl1"),
			new DiscordConnection("secondWebhookUrl2"),
			new DiscordConnection("secondWebhookUrl3")
		);

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);
		when(userPreferencesService.getConnectionDetails(second)).thenReturn(secondConnections);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"database",
			"timestamp",
			ObjectType.Image,
			EventType.CREATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(throttleService).throttle(first, message);
		verify(throttleService, never()).throttle(second, message);
		verify(throttleService).throttle(third, message);
		verifyNoInteractions(connectionDetailsService);
		verify(userPreferencesService, never()).getConnectionDetails(first);
		for (ConnectionDetails connection : secondConnections) {
			verify(discordSender).send((DiscordConnection) connection, message);
		}
		verify(userPreferencesService, never()).getConnectionDetails(third);
	}

	@Test
	void sendAlertThrottleTest() {
		UserPreferences first = throttlePreference();
		UserPreferences second = throttlePreference();
		UserPreferences third = throttlePreference();

		Iterator<UserPreferences> userPreferencesIterator = List.of(first, second, third).iterator();
		when(userPreferencesService.getEnabled()).thenReturn(userPreferencesIterator);

		EventNotificationWrapper message = new EventNotificationWrapper(
			"database",
			"timestamp",
			ObjectType.Image,
			EventType.CREATE,
			"objectId",
			JsonNodeFactory.instance.objectNode()
		);

		alertHandler.sendAlert(message);

		verify(throttleService).throttle(first, message);
		verify(throttleService).throttle(second, message);
		verify(throttleService).throttle(third, message);
		verifyNoInteractions(connectionDetailsService);
		verify(userPreferencesService, never()).getConnectionDetails(first);
		verify(userPreferencesService, never()).getConnectionDetails(second);
		verify(userPreferencesService, never()).getConnectionDetails(third);
	}
}
