package tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.checkout.bumpers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import tech.ebp.oqm.core.api.config.CoreApiInteractingEntity;
import tech.ebp.oqm.core.api.model.object.storage.checkout.ItemCheckout;
import tech.ebp.oqm.core.api.model.object.storage.items.transactions.AppliedTransaction;
import tech.ebp.oqm.core.api.model.object.upgrade.SingleUpgradeResult;
import tech.ebp.oqm.core.api.model.object.upgrade.UpgradeCreatedObjectsResults;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.ObjectSchemaVersionBumper;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.UpgradingUtils;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.inventoryItem.bumpers.InvItemBumper2;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.stored.bumpers.StoredItemBumper2;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.stored.bumpers.StoredItemBumper3;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.stored.bumpers.StoredItemBumper4;
import tech.ebp.oqm.core.api.service.schemaVersioning.upgraders.stored.bumpers.StoredItemBumper5;

import java.util.ArrayList;
import java.util.List;

import static tech.ebp.oqm.core.api.model.object.ObjectUtils.OBJECT_MAPPER;

public class CheckoutBumper3 extends ObjectSchemaVersionBumper<ItemCheckout> {

	@Getter(AccessLevel.PRIVATE)
	private final InvItemBumper2 invItemBumper = new InvItemBumper2();

	@Getter(AccessLevel.PRIVATE)
	private final StoredItemBumper4 storedSchemaUpgrader4 = new StoredItemBumper4();
	@Getter(AccessLevel.PRIVATE)
	private final StoredItemBumper5 storedSchemaUpgrader5 = new StoredItemBumper5();

	public CheckoutBumper3() {
		super(3);
	}


	@Override
	protected SingleUpgradeResult bumpObjectSchema(ObjectNode oldObj) {
		UpgradeCreatedObjectsResults createdObjectsResults = new UpgradeCreatedObjectsResults();
		SingleUpgradeResult.SingleUpgradeResultBuilder resultBuilder = SingleUpgradeResult.builder()
														.createdObjects(createdObjectsResults)
														.upgradedObject(oldObj);
		UpgradingUtils.normalizeObjectId(oldObj);
		UpgradingUtils.normalizeObjectId(oldObj, "item");
		UpgradingUtils.normalizeObjectId(oldObj, "checkedOutFrom");
		UpgradingUtils.normalizeObjectId(oldObj, "fromBlock");
		UpgradingUtils.normalizeObjectId(oldObj, "fromStored");
		UpgradingUtils.normalizeObjectId(oldObj, "checkedOutByEntity");
		UpgradingUtils.normalizeObjectId(oldObj, "checkOutTransaction");

		UpgradingUtils.normalizeObjectId((ObjectNode) oldObj.get("checkoutDetails").get("checkedOutFor"), "entity");

		if(oldObj.get("checkoutDate").isObject()){
			oldObj.set("checkoutDate", oldObj.get("checkoutDate").get("zdt"));
		}
		if(oldObj.get("checkoutDate").isTextual()){
			UpgradingUtils.dequoteString(oldObj, "checkoutDate");
		}

		JsonNode checkedOut = oldObj.get("checkedOut");

		if(checkedOut.isObject()) {
			ObjectNode checkedOutObject = (ObjectNode) checkedOut;

			int curVersion = checkedOutObject.get("schemaVersion").asInt();
			if(curVersion == 3){
				this.getStoredSchemaUpgrader4().bumpObject(checkedOutObject);
			}
			curVersion = checkedOut.get("schemaVersion").asInt();
			if(curVersion == 4){
				this.getStoredSchemaUpgrader5().bumpObject(checkedOutObject);
			}

			UpgradingUtils.normalizeObjectId(checkedOutObject);
			UpgradingUtils.normalizeObjectId(checkedOutObject, "item");
			UpgradingUtils.deserializeJsonField(checkedOutObject, "amount");

			if(!checkedOutObject.has("state")) {
				ObjectNode state = checkedOutObject.putObject("state");
				state.put("type", "STORED");
				state.set("storageBlock", oldObj.get("fromBlock"));
			}
		} else {
			UpgradingUtils.deserializeJsonField(oldObj, "checkedOut");
		}

		return resultBuilder.build();
	}
}
