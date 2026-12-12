package tech.ebp.oqm.plugin.alertMessenger.health;

import io.quarkus.panache.common.Page;
import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsRepository;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.EncryptionService;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.WebhookConnection;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferencesService;
import tech.ebp.oqm.plugin.alertMessenger.utils.EncryptedResetMode;

import java.util.Optional;
import java.util.Set;

@ApplicationScoped
@Slf4j
public class EncryptionKeyStartupCheck {
	@Inject
	ConnectionDetailsService connectionDetailsService;

	@Inject
	ConnectionDetailsRepository connectionDetailsRepository;

	@Inject
	EncryptionService encryptionService;

	@Inject
	UserPreferencesService userPreferencesService;

	@Inject
	EncryptionKeyState encryptionKeyState;

	@ConfigProperty(name = "service.encryption-secret")
	String secret;

	@ConfigProperty(name = "service.old-encryption-secret")
	Optional<String> oldSecret;

	@ConfigProperty(name = "service.reset-mode", defaultValue = "none")
	EncryptedResetMode resetMode;

	private static final String WEBHOOK_PREFIX = "https://";

	void onStartup(@Observes StartupEvent ev) {
		try {
			if (!encryptionKeyState.checkFormat(secret)) {
				encryptionKeyState.markInvalid(encryptionKeyState.getFormatReason());
				log.error(encryptionKeyState.getFormatReason());
				return;
			}

			if (!canDecrypt()) {
				String reason = "Configured encryption key cannot encrypt/decrypt a test value";
				encryptionKeyState.markInvalid(reason);
				log.error(reason);
				return;
			}

			this.handleResetMode();

			if (encryptionKeyState.isValid() && oldSecret.isPresent()) {
				log.info("Encryption key is valid, may remove old-encrypted-secret from the configuration.");
			}
		} catch (Exception e) {
			log.error("Encryption key check failed", e);
			encryptionKeyState.markInvalid(e.getMessage() == null ? "Encryption key check failed" : e.getMessage());
		}
	}

	private void handleResetMode() {
		switch (resetMode) {
			case EncryptedResetMode.NONE -> {
				if (canDecryptExisting()) {
					encryptionKeyState.markValid();
				} else {
					String reason = "Stored connections cannot be decrypted with the configured key. Set the correct key or use reset-mode=reset/migrate";
					encryptionKeyState.markInvalid(reason);
					log.error(reason);
				}
			}
			case EncryptedResetMode.RESET -> {
				if (canDecryptExisting()) {
					encryptionKeyState.markValid();
				} else {
					log.warn("Cannot decrypt connections, resetting all of them.");
					this.resetConnections();
					encryptionKeyState.markValid();
				}
			}
			case EncryptedResetMode.MIGRATE -> {
				if (canDecryptExisting()) {
					encryptionKeyState.markValid();
				} else {
					String old = oldSecret.filter(EncryptionKeyState::isSecretValid).orElse(null);
					if (old == null) {
						String reason = "reset-mode=migrate, but old-encrypted-secret is missing or invalid";
						encryptionKeyState.markInvalid(reason);
						log.error(reason);
						return;
					}
					connectionDetailsService.migrateConnections(old);
					encryptionKeyState.markValid();
				}
			}
			default -> {
				String reason = "Unknown reset-mode: " + resetMode;
				encryptionKeyState.markInvalid(reason);
				log.error(reason);
			}
		}
	}

	private boolean canDecryptExisting() {
		try {
			Optional<String> destination = connectionDetailsRepository.find("webhookUrl exists", true)
				.page(Page.of(0, 1))
				.firstResultOptional()
				.filter(WebhookConnection.class::isInstance)
				.map(WebhookConnection.class::cast)
				.map(WebhookConnection::getWebhookUrl)
				.map(encryptionService::decrypt);
			if (destination.isEmpty()) {
				log.debug("No webhook connections found, skipping encryption health check.");
				return true;
			}
			return destination.get().startsWith(WEBHOOK_PREFIX);
		} catch (RuntimeException e) {
			log.debug("Configured encryption key cannot decrypt stored webhook URL.", e);
			return false;
		}
	}

	private boolean canDecrypt() {
		try {
			String test = "test-value";
			return test.equals(encryptionService.decrypt(encryptionService.encrypt(test)));
		} catch (RuntimeException e) {
			log.debug("Configured key cannot encrypt/decrypt a test value.", e);
			return false;
		}
	}

	@Transactional
	public void resetConnections() {
		Set<ObjectId> deletedIds = connectionDetailsService.deleteConnections();
		userPreferencesService.removeConnectionDetailIds(deletedIds);
		log.info("All webhook connections have been deleted due to encryption key reset.");
	}
}
