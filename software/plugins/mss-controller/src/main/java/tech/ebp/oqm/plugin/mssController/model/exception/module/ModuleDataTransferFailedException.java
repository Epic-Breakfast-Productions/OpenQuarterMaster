package tech.ebp.oqm.plugin.mssController.model.exception.module;

import lombok.Getter;

public class ModuleDataTransferFailedException extends Exception {

	public ModuleDataTransferFailedException(String message) {
		super(message);
	}

	public ModuleDataTransferFailedException(String message, Throwable cause) {
		super(message, cause);
	}

	public ModuleDataTransferFailedException(Throwable cause) {
		super(cause);
	}

	protected ModuleDataTransferFailedException(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace) {
		super(message, cause, enableSuppression, writableStackTrace);
	}
}
