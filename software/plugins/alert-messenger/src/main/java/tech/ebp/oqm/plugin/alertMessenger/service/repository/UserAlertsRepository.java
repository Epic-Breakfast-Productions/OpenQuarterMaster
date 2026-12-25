package tech.ebp.oqm.plugin.alertMessenger.service.repository;

import io.quarkus.mongodb.panache.PanacheMongoRepository;
import io.quarkus.mongodb.panache.PanacheQuery;
import io.quarkus.panache.common.Page;
import jakarta.enterprise.context.ApplicationScoped;
import org.bson.types.ObjectId;
import tech.ebp.oqm.plugin.alertMessenger.model.UserAlerts;

import java.util.Iterator;
import java.util.Optional;

@ApplicationScoped
public class UserAlertsRepository implements PanacheMongoRepository<UserAlerts> {

    public Optional<UserAlerts> findByObjectIdAndUserId(String id, String userId) {
        if (!ObjectId.isValid(id)) {
            return Optional.empty();
        }
        return findByIdOptional(new ObjectId(id)).filter(userAlerts -> userId.equals(userAlerts.userId));
    }

    public Optional<UserAlerts> findByObjectId(ObjectId id) {
        if (!ObjectId.isValid(id.toHexString())) {
            return Optional.empty();
        }
        return findByIdOptional(id);
    }

    public PanacheQuery<UserAlerts> findAllPagedByUserId(String userId, int pageIndex, int pageSize) {
        return find("userId", userId).page(Page.of(pageIndex, pageSize));
    }

    public PanacheQuery<UserAlerts> findAllPaged(int pageIndex, int pageSize) {
        return findAll().page(Page.of(pageIndex, pageSize));
    }

	public Iterator<UserAlerts> getEnabled() {
		return find("enabled", true).stream().iterator();
	}

	public Optional<UserAlerts> findByConnectionDetailId(ObjectId connectionDetailId) {
		return find("connectionDetailIds", connectionDetailId).firstResultOptional();
	}
}
