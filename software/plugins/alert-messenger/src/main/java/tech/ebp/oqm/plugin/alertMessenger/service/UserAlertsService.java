package tech.ebp.oqm.plugin.alertMessenger.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.NotFoundException;
import org.bson.types.ObjectId;
import tech.ebp.oqm.plugin.alertMessenger.model.connections.ConnectionDetails;
import tech.ebp.oqm.plugin.alertMessenger.service.repository.UserAlertsRepository;
import tech.ebp.oqm.plugin.alertMessenger.model.UserAlerts;

import java.time.Duration;
import java.util.Iterator;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@ApplicationScoped
public class UserAlertsService {

    @Inject
    UserAlertsRepository repository;

    @Inject
    ConnectionDetailsService connectionDetailsService;

    public List<UserAlerts> getForUser(String userId, int pageIndex, int pageSize) {
        return this.repository.findAllPagedByUserId(userId, pageIndex, pageSize).list();
    }

    public List<UserAlerts> getAll(int pageIndex, int pageSize) {
        return this.repository.findAllPaged(pageIndex, pageSize).list();
    }

    public Iterator<UserAlerts> getEnabled() {
        return this.repository.getEnabled();
    }

    public UserAlerts get(String id, String userId) {
        return repository.findByObjectIdAndUserId(id, userId)
            .orElseThrow(() -> new RuntimeException("User alerts settings not found"));
    }

    public UserAlerts get(ObjectId id) {
        return repository.findByObjectId(id)
            .orElseThrow(() -> new NotFoundException("User alerts settings not found"));
    }

    public UserAlerts create(UserAlerts entity, String id) {
        entity.userId = id;
        if (entity.connectionDetailIds == null) {
            throw new IllegalArgumentException("Connection detail IDs cannot be null");
        }
        this.validateThrottleTime(entity.throttleTime);

        validateConnectionOwnership(entity.connectionDetailIds, id);
        this.repository.persist(entity);
        return entity;
    }

    public UserAlerts update(UserAlerts request, String id, String userId) {
        this.validateThrottleTime(request.throttleTime);

        UserAlerts entity = this.get(id, userId);
        entity.name = request.name;
        entity.description = request.description;
        entity.enabled = request.enabled;
        entity.databaseId = request.databaseId;
        entity.throttleTime = request.throttleTime;
        entity.objectTypes = request.objectTypes;
        entity.eventTypes = request.eventTypes;

        if (request.connectionDetailIds == null) {
            throw new IllegalArgumentException("Connection detail IDs cannot be null");
        }

        entity.connectionDetailIds = request.connectionDetailIds;
        validateConnectionOwnership(entity.connectionDetailIds, userId);
        this.repository.update(entity);
        return entity;
    }

    public List<ConnectionDetails> getConnectionDetails(UserAlerts userAlerts) {
        return connectionDetailsService.getByIds(userAlerts.connectionDetailIds == null ? List.of() : userAlerts.connectionDetailIds);
    }

    public void deleteById(String id, String userId) {
        this.repository.delete(this.get(id, userId));
    }

    private void validateConnectionOwnership(List<ObjectId> connectionIds, String userId) {
        if (connectionIds.isEmpty()) {
            return;
        }
        List<ConnectionDetails> connections = connectionDetailsService.getByIds(connectionIds);
        if (connections.size() != connectionIds.size()
            || connections.stream().anyMatch(connection -> !Objects.equals(userId, connection.getUserId()))) {
            throw new IllegalArgumentException("Connection details must belong to the current user");
        }
    }

    private void validateThrottleTime(Duration throttleTime) {
        if (throttleTime == null || throttleTime.isNegative() || throttleTime.compareTo(Duration.ofDays(30)) > 0) {
            throw new IllegalArgumentException("Throttle time must be between 0 and 30 days");
        }
    }

	public void removeConnectionDetailIds(Set<ObjectId> deletedIds) {
		for (ObjectId deletedId : deletedIds) {
			repository.findByConnectionDetailId(deletedId).ifPresent(userAlerts -> {
				userAlerts.connectionDetailIds.remove(deletedId);
				deletedIds.remove(deletedId);
				repository.update(userAlerts);
			});
		}
	}
}
