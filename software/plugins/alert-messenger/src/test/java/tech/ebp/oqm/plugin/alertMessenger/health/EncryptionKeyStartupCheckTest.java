package tech.ebp.oqm.plugin.alertMessenger.health;

import io.quarkus.mongodb.panache.PanacheQuery;
import io.quarkus.panache.common.Page;
import io.quarkus.runtime.StartupEvent;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsRepository;
import tech.ebp.oqm.plugin.alertMessenger.connections.ConnectionDetailsService;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.EncryptionService;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.WebhookConnection;
import tech.ebp.oqm.plugin.alertMessenger.preferences.UserPreferencesService;
import tech.ebp.oqm.plugin.alertMessenger.utils.EncryptedResetMode;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class EncryptionKeyStartupCheckTest {

	@Mock
	ConnectionDetailsService connectionDetailsService;

	@Mock
	ConnectionDetailsRepository connectionDetailsRepository;

	@Mock
	EncryptionService encryptionService;

	@Mock
	UserPreferencesService userPreferencesService;

	@Spy
	EncryptionKeyState encryptionKeyState = new EncryptionKeyState();

	@InjectMocks
	EncryptionKeyStartupCheck encryptionKeyStartupCheck;

	private static final String SELF_CHECK_VALUE = "test-value";
	private static final String SELF_CHECK_ENCRYPTED_VALUE = "self-check-encrypted";
	private static final String DESTINATION_URL = "https://openquartermaster.com";
	private static final String ENCRYPTED_DESTINATION_URL = "stored-encrypted";

	@BeforeEach
	void setUp() {
		encryptionKeyStartupCheck.secret = "valid-secret";
		encryptionKeyStartupCheck.oldSecret = Optional.empty();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.NONE;
	}

	private void canDecrypt() {
		when(encryptionKeyState.checkFormat(any())).thenReturn(true);
		when(encryptionService.encrypt(SELF_CHECK_VALUE)).thenReturn(SELF_CHECK_ENCRYPTED_VALUE);
		when(encryptionService.decrypt(SELF_CHECK_ENCRYPTED_VALUE)).thenReturn(SELF_CHECK_VALUE);
	}

	private void existingWebhook(WebhookConnection connection) {
		PanacheQuery<ConnectionDetails> query = mock(PanacheQuery.class);
		when(connectionDetailsRepository.find("webhookUrl exists", true)).thenReturn(query);
		when(query.page(any(Page.class))).thenReturn(query);
		when(query.firstResultOptional()).thenReturn(Optional.of(connection));
	}

	@Test
	void invalidFormatMarksInvalidAndStops() {
		when(encryptionKeyState.checkFormat(any())).thenReturn(false);
		when(encryptionKeyState.getFormatReason()).thenReturn("bad format");

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markInvalid("bad format");
		verifyNoInteractions(encryptionService, connectionDetailsService, connectionDetailsRepository, userPreferencesService);
	}

	@Test
	void failedSelfCheckMarksInvalid() {
		when(encryptionKeyState.checkFormat(any())).thenReturn(true);
		when(encryptionService.encrypt(SELF_CHECK_VALUE)).thenThrow(new RuntimeException());

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionService).encrypt(SELF_CHECK_VALUE);
		verify(encryptionKeyState).markInvalid("Configured encryption key cannot encrypt/decrypt a test value");
		verifyNoInteractions(connectionDetailsService, connectionDetailsRepository, userPreferencesService);
	}

	@Test
	void successfulStartupWithResetModeNoneDecryptsExistingWebhook() {
		this.canDecrypt();
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn(DESTINATION_URL);

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markValid();
		assertEquals("OK", encryptionKeyState.getReason());
		assertTrue(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void failedStartupWithResetModeNone() {
		this.canDecrypt();
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn("not-https-url");

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markInvalid("Stored connections cannot be decrypted with the configured key. Set the correct key or use reset-mode=reset/migrate");
		assertEquals("Stored connections cannot be decrypted with the configured key. Set the correct key or use reset-mode=reset/migrate", encryptionKeyState.getReason());
		assertFalse(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void successfulStartupWithResetModeResetDecryptsExistingWebhook() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.RESET;
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn(DESTINATION_URL);

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markValid();
		assertEquals("OK", encryptionKeyState.getReason());
		assertTrue(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void failedStartupWithResetModeResetResets() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.RESET;
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn("not-https-url");

		Set<ObjectId> deletedIds = Set.of(new ObjectId(), new ObjectId());
		when(connectionDetailsService.deleteConnections()).thenReturn(deletedIds);

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(connectionDetailsService).deleteConnections();
		verify(userPreferencesService).removeConnectionDetailIds(deletedIds);
		verify(encryptionKeyState).markValid();
		assertEquals("OK", encryptionKeyState.getReason());
		assertTrue(encryptionKeyState.isValid());
	}

	@Test
	void successfulStartupWithResetModeMigrateDecryptsExistingWebhook() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.MIGRATE;
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn(DESTINATION_URL);

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markValid();
		assertEquals("OK", encryptionKeyState.getReason());
		assertTrue(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void failedStartupWithResetModeMigrateKeyIsMissing() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.MIGRATE;
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn("not-https-url");

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markInvalid("reset-mode=migrate, but old-encrypted-secret is missing or invalid");
		assertEquals("reset-mode=migrate, but old-encrypted-secret is missing or invalid", encryptionKeyState.getReason());
		assertFalse(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void failedStartupWithResetModeMigrateKeyIsInvalidFormat() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.MIGRATE;
		encryptionKeyStartupCheck.oldSecret = Optional.of("invalid-secret");
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn("not-https-url");

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(encryptionKeyState).markInvalid("reset-mode=migrate, but old-encrypted-secret is missing or invalid");
		assertEquals("reset-mode=migrate, but old-encrypted-secret is missing or invalid", encryptionKeyState.getReason());
		assertFalse(encryptionKeyState.isValid());
		verifyNoInteractions(connectionDetailsService, userPreferencesService);
	}

	@Test
	void successfulStartupWithResetModeMigrateMigrates() {
		this.canDecrypt();
		encryptionKeyStartupCheck.resetMode = EncryptedResetMode.MIGRATE;
		encryptionKeyStartupCheck.oldSecret = Optional.of("**valid-secret**");
		WebhookConnection connection = mock(WebhookConnection.class);
		this.existingWebhook(connection);
		when(connection.getWebhookUrl()).thenReturn(ENCRYPTED_DESTINATION_URL);
		when(encryptionService.decrypt(ENCRYPTED_DESTINATION_URL)).thenReturn("not-https-url");

		encryptionKeyStartupCheck.onStartup(new StartupEvent());

		verify(connectionDetailsService).migrateConnections("**valid-secret**");
		verify(encryptionKeyState).markValid();
		assertEquals("OK", encryptionKeyState.getReason());
		assertTrue(encryptionKeyState.isValid());
		verifyNoInteractions(userPreferencesService);
	}
}
