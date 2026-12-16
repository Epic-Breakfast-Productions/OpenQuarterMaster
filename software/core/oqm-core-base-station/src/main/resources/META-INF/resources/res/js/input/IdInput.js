import {PageUtility} from "../utilClasses/PageUtility.js";
import {Icons} from "../Icons.js";

/**
 * Class to handle inputs to a standardized file input.
 */
export class IdInput extends PageUtility {

	static Input = class {
		static getIdInputContainer(innerElementJq){
			return innerElementJq.closest(".objectIdSearchFormInput");
		}
		static getIdInputListContainer(idInputJq){
			return idInputJq.find(".objectIdSearchIds");
		}

		static newIdInput() {
			return $(`<div class="input-group input-group-sm mb-1">
						<input type="text" pattern="^[a-fA-F0-9]{24}$" class="form-control" name="id" aria-label="ID input." placeholder="ID">
						<button class="btn btn-outline-secondary" type="button" aria-label="Remove ID" onclick="IdInput.removeIdInput(this);">
							`+Icons.remove+`
						</button>
					</div>`);
		}
	}

	static addNewIdInput(buttonJs, idToAdd = null) {
		console.log("Adding new id input: ", buttonJs, idToAdd);
		let idInput = IdInput.Input.getIdInputContainer($(buttonJs));
		let idListContainer = IdInput.Input.getIdInputListContainer(idInput);

		let newInput = IdInput.Input.newIdInput();

		if(idToAdd){
			newInput.find("input").val(idToAdd);
		}
		idListContainer.append(newInput);
	}

	static removeIdInput(buttonJs) {
		console.log("Removing id input: ", buttonJs);
		let idEntryContainer = $(buttonJs).parent();
		idEntryContainer.remove();
	}


	static {
		window.IdInput = this;
	}
}
