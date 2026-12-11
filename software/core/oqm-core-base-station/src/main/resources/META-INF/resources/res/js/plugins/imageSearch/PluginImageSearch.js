import {Icons} from "../../Icons.js";
import {Rest} from "../../Rest.js";
import {ImageSearchSelect} from "../../obj/media/ImageSearchSelect.js";
import {ItemAddEdit} from "../../obj/item/ItemAddEdit.js";
import {KeywordAttUtils} from "../../obj/ObjViewUtils.js";
import {KeywordAttEdit} from "../../obj/ObjEditUtils.js";
import {PageMessageUtils} from "../../PageMessageUtils.js";
import {Identifiers} from "../../Identifiers.js";
import {Pricing} from "../../Pricing.js";
import {PageUtility} from "../../utilClasses/PageUtility.js";
import {FileInput} from "../../input/FileInput.js";
import {IdInput} from "../../input/IdInput.js";

export class PluginImageSearch extends PageUtility {



	static handleSearchSubmit(e){
		e.preventDefault();
		let formJq = $(e.target);
		console.log("Submitting image search form: ", formJq);

		let input = formJq.find(".fileInputHiddenInput");
		let file = input[0].files[0];

		let formData = new FormData();

		formData.append('file', file);
		formData.append("fileName", file.name);

		//other?


		Rest.call({
			url: Rest.pluginRoot + "/imageSearch/search",
			method: "POST",
			data: formData,
			dataType: false,
			spinnerContainer: formJq,
			done: function (data) {
				console.log("Got image search data: ", data);

				if(data.numItems <= 0){
					console.log("No results!");
					formJq.find(".notFoundDisplay").show();
					return;
				}

				let itemSearchContainerJq = formJq.closest(".itemSearchContainer");
				let itemSearchFormJq = itemSearchContainerJq.find(".pagingSearchForm");

				itemSearchFormJq.trigger("reset");

				let idInputJq = itemSearchFormJq.find(".objectIdSearchFormInput");
				data.results.forEach((result) => {
					console.log("Adding found result: ", result);
					IdInput.addNewIdInput(idInputJq, result.itemId);
				});

				itemSearchFormJq.trigger("submit");
			}
		});
	}






	static async getStatus() {
		Rest.call({
			url: Rest.passRoot + "/plugin/imageSearch/status",
			done: async function (data) {
				console.log("status data: ", data);
			},
			// failMessagesDiv: ExtItemSearch.extItemSearchSearchFormMessages
		});
	}

	static {
		window.PluginImageSearch = this;

	}
}
