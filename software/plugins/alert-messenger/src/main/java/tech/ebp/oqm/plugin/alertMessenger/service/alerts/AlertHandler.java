package tech.ebp.oqm.plugin.alertMessenger.service.alerts;

import io.quarkus.arc.All;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.HistoryEventFilter;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.service.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.model.UserAlerts;
import tech.ebp.oqm.plugin.alertMessenger.service.UserAlertsService;
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.service.ThrottleService;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionType;

import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The AlertHandler class is responsible for managing the sending of alerts based on user alert settings.
 * Filters events according to user-defined criteria.
 * Able to send batch and individual alerts.
 * Channels are defined in ConnectionType enum and implemented in AlertSender interface.
 */

@Slf4j
@ApplicationScoped
public class AlertHandler {
    @Inject
    @All
    List<AlertSender<? extends ConnectionDetails>> senderInstances;

    @Inject
    UserAlertsService userAlertsService;

    @Inject
    ConnectionDetailsService connectionDetailsService;

    private Map<ConnectionType, AlertSender> alertSenders;

    @Inject
    ThrottleService throttleService;

    @PostConstruct
    void initializeSenders() {
        alertSenders = senderInstances.stream()
            .collect(Collectors.toUnmodifiableMap(
                AlertSender::messageChannel,
                Function.identity()
            ));
        log.debug("Initialized alert senders: {}", alertSenders.keySet());
    }

    private static boolean filterEvent(EventNotificationWrapper message, UserAlerts userAlerts) {
        return HistoryEventFilter.filter(message, HistoryEventFilter.FilterOptions.builder()
            .objectType(userAlerts.objectTypes)
            .eventType(userAlerts.eventTypes)
            .databaseId(userAlerts.databaseId)
            .build());
    }

    public void sendAlert(EventNotificationWrapper message) {
        Iterator<UserAlerts> iterator = userAlertsService.getEnabled();
        while (iterator.hasNext()) {
            UserAlerts userAlerts = iterator.next();
            if (filterEvent(message, userAlerts)) {
                if (!userAlerts.isThrottleSet()) {
                    for (ConnectionDetails connectionDetails : userAlertsService.getConnectionDetails(userAlerts)) {
                        log.debug("Connection details type: {}", connectionDetails.getType());
                        this.sendAlert(connectionDetails, message);
                    }
                } else {
                    throttleService.throttle(userAlerts, message);
                    log.debug("Throttled connection details: {}", userAlerts);
                }
            }
        }
    }

    private void sendAlert(ConnectionDetails connectionDetails, EventNotificationWrapper event) {
        AlertSender sender = alertSenders.get(connectionDetails.getType());
        if (sender != null) {
            try {
                sender.send(connectionDetails, event);
				connectionDetailsService.deleteLastError(connectionDetails);
            } catch (Exception e) {
                String error = this.sanitizeError(e);
                connectionDetailsService.updateLastError(connectionDetails, error);
                log.error("Error sending alert via {}: {}", connectionDetails.getType(), error);
            }
        } else {
            log.warn("No sender found for message channel: {}", connectionDetails.getType());
        }
    }

    public void sendMetrics(ConnectionDetails connectionDetails, EventMetrics eventmetrics) {
        log.debug("Sending metrics for connection details: {}", connectionDetails.id);
        AlertSender sender = alertSenders.get(connectionDetails.getType());
        if (sender != null) {
            try {
                sender.sendMetrics(connectionDetails, eventmetrics);
                connectionDetailsService.deleteLastError(connectionDetails);
            } catch (Exception e) {
                String error = this.sanitizeError(e);
                connectionDetailsService.updateLastError(connectionDetails, error);
                log.error("Error sending alert via {}: {}", connectionDetails.getType(), error);
            }
        } else {
            log.warn("No sender found for message channel: {}", connectionDetails.getType());
        }
    }

    private String sanitizeError(Exception exception) {
        String message = exception.getMessage();
        return message == null || message.isBlank() ? exception.getClass().getSimpleName() : message;
    }
}
