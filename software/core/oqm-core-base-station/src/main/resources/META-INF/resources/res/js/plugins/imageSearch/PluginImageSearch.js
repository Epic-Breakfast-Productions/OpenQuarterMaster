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

export class PluginImageSearch extends PageUtility {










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
