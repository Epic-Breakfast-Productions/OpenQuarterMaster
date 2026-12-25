package tech.ebp.oqm.plugin.alertMessenger.service.repository;

import io.quarkus.mongodb.panache.PanacheMongoRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.bson.types.ObjectId;
import tech.ebp.oqm.plugin.alertMessenger.model.EventMetrics;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class EventMetricsRepository implements PanacheMongoRepository<EventMetrics> {
    public List<EventMetrics> findReady(Instant time) {
        return find("sendTime <= ?1", time).list();
    }

    public Optional<EventMetrics> findByUserAlertsId(ObjectId userAlertsId) {
        return find("userAlertsId", userAlertsId).firstResultOptional();
    }
}
