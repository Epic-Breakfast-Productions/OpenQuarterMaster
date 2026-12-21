package tech.ebp.oqm.core.api.exception;

import com.fasterxml.jackson.core.JsonProcessingException;
import org.bson.types.ObjectId;

public class UpgradeFailedException extends RuntimeException {


	public UpgradeFailedException(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace) {
		super(message, cause, enableSuppression, writableStackTrace);
	}

	public UpgradeFailedException(Throwable cause) {
		super(cause);
	}

	public UpgradeFailedException(String message, Throwable cause) {
		super(message, cause);
	}

	public UpgradeFailedException(String message) {
		super(message);
	}

	public UpgradeFailedException(JsonProcessingException e, Class<?> clazz, ObjectId objectId, int curVersion) {
		super(
			"Failed to parse upgraded json of " + clazz.getSimpleName() + " from version "+curVersion+" to latest. Object id: "+objectId.toHexString()+". Error: " + e.getMessage(),
			e
		);
	}
}
