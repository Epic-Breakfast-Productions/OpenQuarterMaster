package tech.ebp.oqm.plugin.imageSearch.model;

import lombok.*;

@Data
@Setter(AccessLevel.PROTECTED)
@AllArgsConstructor
@NoArgsConstructor
public final class SynchronizeEvent {
	private boolean clearDb = false;
}
