package tech.ebp.oqm.plugin.imageSearch.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class SystemStatus {
	private boolean processingResnet;
	private boolean handlingEvent;

	@JsonProperty(access = JsonProperty.Access.READ_ONLY)
	public boolean isProcessing(){
		return this.isProcessingResnet() || this.isHandlingEvent();
	}
}