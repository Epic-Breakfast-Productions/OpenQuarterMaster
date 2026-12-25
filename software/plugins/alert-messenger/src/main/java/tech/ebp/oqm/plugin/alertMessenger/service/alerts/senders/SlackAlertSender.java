package tech.ebp.oqm.plugin.alertMessenger.service.alerts.senders;

import jakarta.enterprise.context.ApplicationScoped;
import lombok.extern.slf4j.Slf4j;
import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.plugin.alertMessenger.utils.webhooks.WebhookClient;
import tech.ebp.oqm.plugin.alertMessenger.service.alerts.AlertSender;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.SlackConnection;
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionType;
import tech.ebp.oqm.plugin.alertMessenger.utils.webhooks.slack.SlackWebhookMessage;

import java.util.stream.Collectors;

/**
 * Sends alerts to Slack using webhooks.
 * `docs`: https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/
 */
@ApplicationScoped
@Slf4j
public class SlackAlertSender extends WebhookSender implements AlertSender<SlackConnection> {

    @Override
    public ConnectionType messageChannel() {
        return ConnectionType.SLACK;
    }

    @Override
    public void send(SlackConnection connection, EventNotificationWrapper event) {
        log.debug("Sending alert via Slack");
        try (WebhookClient client = buildClient(connection)) {
            String text = event.toString();
            client.send(new SlackWebhookMessage(text));
        } catch (Exception e) {
            log.error("Failed to send Slack alert batch for user {}", connection.getUserId(), e);
            throw new IllegalStateException("Slack delivery failed", e);
        }
    }

    @Override
    public void sendMetrics(SlackConnection connection, EventMetrics eventMetrics) {
        log.debug("Sending alert via Slack");
        try (WebhookClient client = buildClient(connection)) {
            String text = formatEventMetrics(eventMetrics);
            client.send(new SlackWebhookMessage(text));
        } catch (Exception e) {
            log.error("Failed to send Slack alert batch for user {}", connection.getUserId(), e);
            throw new IllegalStateException("Slack delivery failed", e);
        }
    }

    private static String formatEventMetrics(EventMetrics eventMetrics) {
        return "Event Counts by Database ID:\n" + eventMetrics.getEventCountsByDatabaseId().entrySet().stream()
            .map(entry -> "    " + entry.getKey() + ": " + entry.getValue())
            .collect(Collectors.joining("\n"));
    }

}
