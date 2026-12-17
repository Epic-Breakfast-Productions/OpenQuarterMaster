import {Rest} from "../../Rest.js";
import {ModalUtils} from "../../ModalUtils.js";
import {PageUtility} from "../../utilClasses/PageUtility.js";

//TODO:: rework like storageBlockSearchSelect
export class ItemSearchSelect extends PageUtility {
	static itemSearchSelectModal= $("#itemSearchSelectModal");
	static itemSearchSelectForm= $("#itemSearchSelectForm");
	static itemSearchSelectResults= $("#itemSearchSelectResults");

	static selectItem(itemName, itemId, inputIdPrepend, otherModalId) {
		console.log("Selected item: " + itemId + " - " + itemName);
		let nameInputId = inputIdPrepend + "Id";
		let nameInputName = inputIdPrepend + "Name";

		$("#" + nameInputId).val(itemId);
		$("#" + nameInputName).val(itemName);
		$("#" + nameInputId).trigger("change");
	}

	static setupItemSearchModal(inputIdPrepend, buttonPressed) {
		console.log("setting up itemSearchModal:", inputIdPrepend);
		ModalUtils.setReturnModal(ItemSearchSelect.itemSearchSelectModal, buttonPressed);
		ItemSearchSelect.itemSearchSelectModal.attr("data-bs-inputIdPrepend", inputIdPrepend);
		ItemSearchSelect.itemSearchSelectForm.submit();
	}

	static clearSearchInput(clearButtPushed, trigger = true){
		//TODO:: update to be okay with container or button pushed
		clearButtPushed.siblings("input[name=itemName]").val("");
		clearButtPushed.siblings("input[name=item]").val("");
		if(trigger) {
			clearButtPushed.siblings("input[name=item]").trigger("change");
		}
	}

	static resetInput(inputJq, trigger = true){
		ItemSearchSelect.clearSearchInput(inputJq.find("button.clearButton"), trigger);
	}

	static {
		window.ItemSearchSelect = this;

		console.log("Initializing item search select.");
		ItemSearchSelect.itemSearchSelectForm.on("submit", function (event) {
			event.preventDefault();
			console.log("Submitting search form.");

			let searchParams = new URLSearchParams(new FormData(event.target));
			console.log("URL search params: " + searchParams);

			Rest.call({
				spinnerContainer: ItemSearchSelect.itemSearchSelectModal.get(0),
				url: Rest.passRoot + "/inventory/item?" + searchParams,
				returnType:"html",
				method: 'GET',
				failNoResponse: null,
				failNoResponseCheckStatus: true,
				extraHeaders: {
					"accept": "text/html",
					"actionType": "select",
					"searchFormId": "storageSearchSelectForm",
					"inputIdPrepend": ItemSearchSelect.itemSearchSelectModal.attr("data-bs-inputIdPrepend"),
					"otherModalId": ItemSearchSelect.itemSearchSelectModal.attr("data-bs-otherModalId")
				},
				async: false,
				done: function (data) {
					console.log("Got data!");
					ItemSearchSelect.itemSearchSelectResults.html(data);
				}
			});
		});
		console.log("Done initializing item search select.");
	}
};
