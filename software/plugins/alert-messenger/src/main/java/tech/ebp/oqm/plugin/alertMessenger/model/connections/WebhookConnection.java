package tech.ebp.oqm.plugin.alertMessenger.model.connections;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public abstract class WebhookConnection extends ConnectionDetails {
	@NotBlank
	@JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
	private String webhookUrl;

	protected WebhookConnection(ConnectionType type) {
		super(type);
	}
}
