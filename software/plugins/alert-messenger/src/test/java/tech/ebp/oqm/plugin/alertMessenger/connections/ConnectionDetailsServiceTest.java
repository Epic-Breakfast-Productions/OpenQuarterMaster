package tech.ebp.oqm.plugin.alertMessenger.connections;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.EncryptionService;
import tech.ebp.oqm.plugin.alertMessenger.connections.encryption.WebhookConnection;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class ConnectionDetailsServiceTest {

	@Mock
	ConnectionDetailsRepository repository;

	@Mock
	EncryptionService encryptionService;

	@InjectMocks
	ConnectionDetailsService connectionDetailsService;

	private static final String OLD_KEY = "oldKey0123456789";
	private static final SecretKey OLD_SECRET_KEY = new SecretKeySpec(OLD_KEY.getBytes(StandardCharsets.UTF_8), "AES");

	@Test
	void migrateConnections() {
		List<WebhookConnection> connections = List.of(
			new DiscordConnection("webhookUrl1"),
			new DiscordConnection("webhookUrl2"),
			new DiscordConnection("webhookUrl3")
			);
		Iterator<WebhookConnection> iterator = connections.iterator();
		when(repository.findAllWebhooks()).thenReturn(iterator);
		when(encryptionService.migrate("webhookUrl1", OLD_SECRET_KEY)).thenReturn("migratedWebhookUrl1");
		when(encryptionService.migrate("webhookUrl2", OLD_SECRET_KEY)).thenReturn("migratedWebhookUrl2");
		when(encryptionService.migrate("webhookUrl3", OLD_SECRET_KEY)).thenReturn("migratedWebhookUrl3");

		connectionDetailsService.migrateConnections(OLD_KEY);

		verify(repository).update(connections.get(0));
		verify(repository).update(connections.get(1));
		verify(repository).update(connections.get(2));
		verify(encryptionService).migrate("webhookUrl1", OLD_SECRET_KEY);
		verify(encryptionService).migrate("webhookUrl2", OLD_SECRET_KEY);
		verify(encryptionService).migrate("webhookUrl3", OLD_SECRET_KEY);
		assertEquals("migratedWebhookUrl1", connections.get(0).getWebhookUrl());
		assertEquals("migratedWebhookUrl2", connections.get(1).getWebhookUrl());
		assertEquals("migratedWebhookUrl3", connections.get(2).getWebhookUrl());
	}

	@Test
	void migrateConnectionsEmptyIterator() {
		Iterator<WebhookConnection> iterator = Collections.emptyIterator();
		when(repository.findAllWebhooks()).thenReturn(iterator);

		connectionDetailsService.migrateConnections(OLD_KEY);

		verifyNoInteractions(encryptionService);
		verify(repository, never()).update(any(ConnectionDetails.class));
	}
}
