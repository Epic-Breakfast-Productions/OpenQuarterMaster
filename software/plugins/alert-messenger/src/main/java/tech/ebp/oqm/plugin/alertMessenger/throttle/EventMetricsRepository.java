package tech.ebp.oqm.plugin.alertMessenger.throttle;

import io.quarkus.mongodb.panache.PanacheMongoRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.bson.types.ObjectId;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class EventMetricsRepository implements PanacheMongoRepository<EventMetrics> {
    List<EventMetrics> findReady(Instant time) {
        return find("sendTime <= ?1", time).list();
    }

    Optional<EventMetrics> findByUserAlertsId(ObjectId userAlertsId) {
        return find("userAlertsId", userAlertsId).firstResultOptional();
    }
}
