package tech.ebp.oqm.plugin.alertMessenger.model.connections;

import io.quarkus.qute.TemplateEnum;

@TemplateEnum
public enum ConnectionType {
    EMAIL,
    SLACK("hooks.slack.com"),
    // ZULIP,
    DISCORD("discord.com");

    private final String[] allowedWebhookHosts;

    ConnectionType(String... allowedWebhookHosts) {
        this.allowedWebhookHosts = allowedWebhookHosts;
    }

    public String getWebhookHosts() {
        return String.join(",", allowedWebhookHosts);
    }

    public boolean isAllowedWebhookHost(String host) {
        for (String allowedHost : allowedWebhookHosts) {
            if (allowedHost.equalsIgnoreCase(host)) {
                return true;
            }
        }
        return false;
    }

	public String getDisplayName() {
		return name().charAt(0) + name().substring(1).toLowerCase();
	}
}
