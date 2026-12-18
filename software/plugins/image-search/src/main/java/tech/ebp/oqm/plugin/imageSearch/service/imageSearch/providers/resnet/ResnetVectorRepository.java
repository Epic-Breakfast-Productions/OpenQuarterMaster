package tech.ebp.oqm.plugin.imageSearch.service.imageSearch.providers.resnet;

import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.MongoDatabase;
import com.mongodb.client.model.Filters;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import tech.ebp.oqm.plugin.imageSearch.model.resnet.ImageVector;

import java.util.Iterator;

/**
 * Class for handling DB operations for computed Resnet image vectors.
 */
@Slf4j
@ApplicationScoped
public class ResnetVectorRepository {

	private static final String OQM_DB_FIELD = "oqmDbId";
	private static final String COLLECTION_NAME = "resnet-image-vectors";
	private static final String IMAGE_ID_FIELD = "imageId";
	private static final String IMAGE_REVISION_FIELD = "imageRevision";

	@Inject
	@Getter(AccessLevel.PROTECTED)
	MongoClient mongoClient;

	@Getter
	@ConfigProperty(name = "quarkus.mongodb.database")
	String database;

	protected MongoDatabase getMongoDatabase() {
		return this.getMongoClient().getDatabase(this.getDatabase());
	}

	public MongoCollection<ImageVector> getTypedCollection() {
		return this.getMongoDatabase().getCollection(COLLECTION_NAME, ImageVector.class);
	}

	public long getNumVectors(String database) {
		return this.getTypedCollection().countDocuments(Filters.eq(OQM_DB_FIELD, database));
	}

	public Iterator<ImageVector> getAllVectors(String database) {
		return this.getTypedCollection().find(Filters.eq(OQM_DB_FIELD, database)).iterator();
	}

	public Iterator<ImageVector> getAllVectors(){
		return this.getTypedCollection().find().iterator();
	}


	public void deleteImage(String database, String imageId) {
		this.getTypedCollection().deleteMany(Filters.and(Filters.eq(IMAGE_ID_FIELD, imageId), Filters.eq(OQM_DB_FIELD, database)));
	}

	public void deleteAll(){
		this.getTypedCollection().deleteMany(Filters.empty());
	}

	public boolean vectorExists(String oqmDbId, String imageId, int imageRevision){
		return this.getTypedCollection().find(
			Filters.and(
				Filters.eq(OQM_DB_FIELD, oqmDbId),
				Filters.eq(IMAGE_ID_FIELD, imageId),
				Filters.eq(IMAGE_REVISION_FIELD, imageRevision)
			)
		).first() != null;
	}

	public synchronized void addVector(ImageVector vector) {
		if(vectorExists(
			vector.getOqmDbId(),
			vector.getImageId(),
			vector.getImageRevision()
		)){
			log.info("Tried to add a duplicate vector; {}", vector);
			return;
		}

		this.getTypedCollection().insertOne(vector);
	}

	public void deleteVector(ImageVector imageVector){
		this.getTypedCollection().deleteOne(Filters.eq("_id", imageVector.getId()));
	}
}
