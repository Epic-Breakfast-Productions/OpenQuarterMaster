package tech.ebp.oqm.plugin.alertMessenger.service;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventType;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.ObjectType;
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.service.alerts.AlertHandler;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.service.repository.EventMetricsRepository;
import tech.ebp.oqm.plugin.alertMessenger.model.UserAlerts;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class ThrottleServiceTest {

	@Mock
    EventMetricsRepository eventMetricsRepository;

	@Mock
	UserAlertsService userAlertsService;

	@Mock
	ConnectionDetailsService connectionDetailsService;

	@Mock
	AlertHandler alertHandler;

	@InjectMocks
	ThrottleService throttleService;

	private UserAlerts createUserAlerts() {
		UserAlerts userAlerts = new UserAlerts();
		userAlerts.id = new ObjectId();
		userAlerts.setEnabled(true);
		userAlerts.setDatabaseId("database");
		userAlerts.setThrottleTime(Duration.ofMinutes(10));
		userAlerts.setObjectTypes(Set.of(ObjectType.Image));
		userAlerts.setEventTypes(Set.of(EventType.CREATE));
		userAlerts.setConnectionDetailIds(List.of(new ObjectId()));
		return userAlerts;
	}

	private EventNotificationWrapper message(String database, ObjectType objectType, EventType eventType) {
		return new EventNotificationWrapper(database, "timestamp", objectType, eventType, "objectId",
			JsonNodeFactory.instance.objectNode());
	}

	@Test
	void throttleNew() {
		UserAlerts userAlerts = createUserAlerts();
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);
		when(eventMetricsRepository.findByUserAlertsId(userAlerts.id)).thenReturn(Optional.empty());

		Instant before = Instant.now();
		throttleService.throttle(userAlerts, event);
		Instant after = Instant.now();
		ArgumentCaptor<EventMetrics> captor = ArgumentCaptor.forClass(EventMetrics.class);

		verify(eventMetricsRepository).persist(captor.capture());
		EventMetrics actual = captor.getValue();
		assertEquals(userAlerts.id, actual.getUserAlertsId());
		assertEquals(Map.of("database", Map.of("CREATE", 1)), actual.getEventCountsByDatabaseId());
		Duration delay = userAlerts.getThrottleTime();
		assertFalse(actual.getSendTime().isBefore(before.plus(delay)), "sendTime is too early");
		assertFalse(actual.getSendTime().isAfter(after.plus(delay)), "sendTime is too late");
		verifyNoInteractions(userAlertsService, alertHandler);
	}

	@Test
	void throttleExisting() {
		UserAlerts userAlerts = createUserAlerts();
		EventNotificationWrapper event = message("database", ObjectType.Image, EventType.CREATE);
		EventMetrics eventMetrics = new EventMetrics(
			userAlerts.id,
			Instant.now().plus(userAlerts.getThrottleTime()),
			new HashMap<>(Map.of("database", new HashMap<>(Map.of("UPDATE", 1))))
		);
		when(eventMetricsRepository.findByUserAlertsId(userAlerts.id)).thenReturn(Optional.of(eventMetrics));

		throttleService.throttle(userAlerts, event);
		eventMetrics.getEventCountsByDatabaseId().get("database").put("CREATE", 1);
		verify(eventMetricsRepository).update(eventMetrics);
		verifyNoInteractions(userAlertsService, alertHandler);
	}

	@Test
	void process() {
		UserAlerts userAlerts = this.createUserAlerts();
		userAlerts.setConnectionDetailIds(List.of(new ObjectId(), new ObjectId()));
		EventMetrics eventMetrics = new EventMetrics(
			userAlerts.id,
			Instant.now().plus(userAlerts.getThrottleTime()),
			new HashMap<>(Map.of("database", new HashMap<>(Map.of("UPDATE", 1))))
		);
		ConnectionDetails firstConnectionDetails = mock(ConnectionDetails.class);
		ConnectionDetails secondConnectionDetails = mock(ConnectionDetails.class);
		when(userAlertsService.get(eventMetrics.getUserAlertsId())).thenReturn(userAlerts);
		when(connectionDetailsService.getByIds(userAlerts.connectionDetailIds)).thenReturn(List.of(firstConnectionDetails, secondConnectionDetails));

		throttleService.process(eventMetrics);

		verify(alertHandler).sendMetrics(firstConnectionDetails, eventMetrics);
		verify(alertHandler).sendMetrics(secondConnectionDetails, eventMetrics);
		verify(eventMetricsRepository).delete(eventMetrics);
	}
}
