package tech.ebp.oqm.plugin.alertMessenger.service;

import jakarta.ws.rs.BadRequestException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.DiscordConnection;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.EmailConnection;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.UpdateConnectionRequest;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.SlackConnection;
import tech.ebp.oqm.plugin.alertMessenger.service.encryption.EncryptionService;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.WebhookConnection;
import tech.ebp.oqm.plugin.alertMessenger.service.repository.ConnectionDetailsRepository;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionType;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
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


	/**
	 	creates a WebhookConnection object based on the type and url, with some default values for testing purposes.
		in case of expanding to other connection types, you must add more cases to the switch statement
	*/
	private WebhookConnection webhook(ConnectionType type, String url) {
		return switch (type) {
			case DISCORD -> new DiscordConnection(url);
			case SLACK -> new SlackConnection(url);
			default -> throw new IllegalArgumentException("Not a supported webhook type: " + type);
		};
	}

	@Test
	void patchEmailRecipientsIndependently() {
		EmailConnection email = new EmailConnection(Set.of("old@example.org"));
		email.setUserId("owner");
		email.setCc(Set.of("copy@example.org"));
		email.setBcc(Set.of("hidden@example.org"));
		when(repository.findByObjectId("id")).thenReturn(Optional.of(email));

		connectionDetailsService.update("id", new UpdateConnectionRequest(
			null, null, Set.of("new@example.org"), Set.of(), null), "owner");

		assertEquals(Set.of("new@example.org"), email.getDestinations());
		assertEquals(Set.of(), email.getCc());
		assertEquals(Set.of("hidden@example.org"), email.getBcc());
		verify(repository).update(email);
	}

	@Test
	void rejectRecipientsForWebhook() {
		DiscordConnection discord = new DiscordConnection("stored");
		discord.setUserId("owner");
		when(repository.findByObjectId("id")).thenReturn(Optional.of(discord));

		UpdateConnectionRequest request = new UpdateConnectionRequest(null, null, null, null, Set.of());
		assertThrows(BadRequestException.class, () -> connectionDetailsService.update("id", request, "owner"));
		verify(repository, never()).update(discord);
	}

	@ParameterizedTest
	@EnumSource(value = ConnectionType.class, names = {"DISCORD", "SLACK"})
	void migrateConnections(ConnectionType type) {
		List<WebhookConnection> connections = List.of(
			this.webhook(type, "webhookUrl1"),
			this.webhook(type, "webhookUrl2"),
			this.webhook(type, "webhookUrl3")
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
