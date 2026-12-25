package tech.ebp.oqm.plugin.alertMessenger.service.alerts;

import tech.ebp.oqm.lib.core.api.quarkus.runtime.messaging.EventNotificationWrapper;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionType;

public interface AlertSender<C extends ConnectionDetails> {
    ConnectionType messageChannel();
    void send(C connection, EventNotificationWrapper event);
    void sendMetrics(C connection, EventMetrics eventMetrics);
}
