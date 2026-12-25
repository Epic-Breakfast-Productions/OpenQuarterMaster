package tech.ebp.oqm.plugin.alertMessenger.health;

import jakarta.enterprise.context.ApplicationScoped;
import lombok.Getter;

import java.nio.charset.StandardCharsets;

@Getter
@ApplicationScoped
public class EncryptionKeyState {
	private static final String INVALID_FORMAT_REASON = "service.encryption-secret is missing or has invalid length (16/24/32 bytes)";
	private volatile boolean formatValid;
	private volatile String formatReason = "Encryption key format not checked yet";
	private volatile boolean valid;
	private volatile String reason = "Encryption key not checked yet";

	public boolean checkFormat(String secret) {
		this.formatValid = isSecretValid(secret);
		this.formatReason = this.formatValid ? "OK" : INVALID_FORMAT_REASON;
		return this.formatValid;
	}

	public static boolean isSecretValid(String secret) {
		if (secret == null || secret.isBlank()){
			return false;
		}
		int length = secret.getBytes(StandardCharsets.UTF_8).length;
		return length == 16 || length == 24 || length == 32;
	}

	public void markValid() {
		this.valid = true;
		this.reason = "OK";
	}

	public void markInvalid(String reason) {
		this.valid = false;
		this.reason = reason;
	}
}
