package tech.ebp.oqm.plugin.alertMessenger.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.NotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.EmailConnection;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.UpdateConnectionRequest;
import tech.ebp.oqm.plugin.alertMessenger.service.encryption.EncryptionService;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.WebhookConnection;
import tech.ebp.oqm.plugin.alertMessenger.service.repository.ConnectionDetailsRepository;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

@Slf4j
@ApplicationScoped
public class ConnectionDetailsService {

    @Inject
	ConnectionDetailsRepository repository;

    @Inject
    EncryptionService encryptionService;

    public List<ConnectionDetails> getForUser(String userId, int pageIndex, int pageSize) {
        return repository.findAllPagedByUserId(userId, pageIndex, pageSize).list();
    }

    public List<ConnectionDetails> getAll(int pageIndex, int pageSize) {
        return repository.findAllPaged(pageIndex, pageSize).list();
    }

    public List<ConnectionDetails> getByIds(List<ObjectId> ids) {
        return repository.findAllByIds(ids);
    }

    public ConnectionDetails get(String id, String userId) {
        return repository.findByObjectId(id)
            .filter(details -> userId.equals(details.getUserId()))
            .orElseThrow(() -> new NotFoundException("Connection details not found: " + id));
    }

    public ConnectionDetails create(ConnectionDetails details, String userId) {
        details.setUserId(userId);
        repository.persist(details);
        return details;
    }

    public ConnectionDetails update(String id, UpdateConnectionRequest request, String userId) {
        ConnectionDetails existing = get(id, userId);
        if (existing instanceof EmailConnection email) {
            if (request.destinations() != null) {
                email.setDestinations(request.destinations());
            }
            if (request.cc() != null) {
                email.setCc(request.cc());
            }
            if (request.bcc() != null) {
                email.setBcc(request.bcc());
            }
        } else if (request.destinations() != null || request.cc() != null || request.bcc() != null) {
            throw new BadRequestException("Recipients can only be updated for email connections");
        }

        if (request.name() != null) {
            existing.setName(request.name());
        }
        if (request.description() != null) {
            existing.setDescription(request.description());
        }
        repository.update(existing);
        return existing;
    }

    public void delete(String id, String userId) {
        repository.delete(get(id, userId));
    }

    public void updateLastError(ConnectionDetails details, String lastError) {
        repository.updateLastError(details.id, lastError);
    }

	public void deleteLastError(ConnectionDetails details) {
		repository.deleteLastError(details.id);
	}

	public Set<ObjectId> deleteConnections() {
		Set<ObjectId> deletedIds = new HashSet<>();
		Iterator<WebhookConnection> connections = repository.findAllWebhooks();
		while (connections.hasNext()) {
			WebhookConnection webhook = connections.next();
			deletedIds.add(webhook.id);
			repository.delete(webhook);
		}
		return deletedIds;
	}

	public void migrateConnections(String oldSecret) {
		SecretKey oldKey = new SecretKeySpec(oldSecret.getBytes(StandardCharsets.UTF_8), "AES");
		Iterator<WebhookConnection> connections = repository.findAllWebhooks();
		while (connections.hasNext()) {
			WebhookConnection webhook = connections.next();
			String encryptedUrl = webhook.getWebhookUrl();
			String migratedUrl = encryptionService.migrate(encryptedUrl, oldKey);
			webhook.setWebhookUrl(migratedUrl);
			repository.update(webhook);
		}
	}
}
