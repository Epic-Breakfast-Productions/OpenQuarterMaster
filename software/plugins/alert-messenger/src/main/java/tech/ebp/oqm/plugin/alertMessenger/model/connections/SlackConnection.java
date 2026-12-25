package tech.ebp.oqm.plugin.alertMessenger.model.connections;

import com.fasterxml.jackson.annotation.JsonTypeName;
import io.quarkus.mongodb.panache.common.MongoEntity;
import lombok.Getter;
import lombok.Setter;
import org.bson.codecs.pojo.annotations.BsonDiscriminator;
import tech.ebp.oqm.plugin.alertMessenger.model.WebhookConnection;

@Getter
@Setter
@BsonDiscriminator(value = "SLACK")
@JsonTypeName("SLACK")
@MongoEntity(collection = "connectionDetails")
public class SlackConnection extends WebhookConnection {

    public SlackConnection() {
        super(ConnectionType.SLACK);
    }

    public SlackConnection(String webhookUrl) {
        this();
        setWebhookUrl(webhookUrl);
    }
}
