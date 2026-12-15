package tech.ebp.oqm.plugin.imageSearch.model.exception;

/**
 * Exception to encapsulate a failure to process an image due to something wrong with the image
 * itself, or, any error in image processing that isn't due to the setup or connectivity of the service.
 */
public class ImageProcessFailedException extends RuntimeException {
	public ImageProcessFailedException() {
	}

	public ImageProcessFailedException(String message) {
		super(message);
	}

	public ImageProcessFailedException(String message, Throwable cause) {
		super(message, cause);
	}

	public ImageProcessFailedException(Throwable cause) {
		super(cause);
	}

	public ImageProcessFailedException(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace) {
		super(message, cause, enableSuppression, writableStackTrace);
	}
}
