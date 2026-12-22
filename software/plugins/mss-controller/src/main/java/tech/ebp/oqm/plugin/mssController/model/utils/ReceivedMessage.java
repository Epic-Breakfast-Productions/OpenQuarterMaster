package tech.ebp.oqm.plugin.mssController.model.utils;

import lombok.*;
import tech.ebp.oqm.plugin.mssController.model.moduleComm.message.Message;

@Builder
@Data
@AllArgsConstructor
@NoArgsConstructor
public class ReceivedMessage {
	@NonNull
	String storageModuleId;
	@NonNull
	Message message;
}
