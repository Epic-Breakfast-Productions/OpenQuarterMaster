package tech.ebp.oqm.plugin.mssController.model.exception.module;

import lombok.Getter;

public class ModuleDataReceiveFailedException extends ModuleDataTransferFailedException {

	public ModuleDataReceiveFailedException(String message) {
		super(message);
	}

	public ModuleDataReceiveFailedException(String message, Throwable cause) {
		super(message, cause);
	}

	public ModuleDataReceiveFailedException(Throwable cause) {
		super(cause);
	}

	public ModuleDataReceiveFailedException(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace) {
		super(message, cause, enableSuppression, writableStackTrace);
	}
}
