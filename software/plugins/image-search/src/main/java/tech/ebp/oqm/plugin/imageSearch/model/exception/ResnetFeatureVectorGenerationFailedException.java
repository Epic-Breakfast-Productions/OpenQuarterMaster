package tech.ebp.oqm.plugin.imageSearch.model.exception;

public class ResnetFeatureVectorGenerationFailedException extends ImageProcessFailedException {
	public ResnetFeatureVectorGenerationFailedException() {
	}

	public ResnetFeatureVectorGenerationFailedException(String message) {
		super(message);
	}

	public ResnetFeatureVectorGenerationFailedException(String message, Throwable cause) {
		super(message, cause);
	}

	public ResnetFeatureVectorGenerationFailedException(Throwable cause) {
		super(cause);
	}

	public ResnetFeatureVectorGenerationFailedException(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace) {
		super(message, cause, enableSuppression, writableStackTrace);
	}
}
