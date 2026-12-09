import {PageUtility} from "../utilClasses/PageUtility.js";
import {Icons} from "../Icons.js";

/**
 * Class to handle inputs to a standardized file input.
 */
export class FileInput extends PageUtility {

	static Input = class {

		static getDrop(inputJq){
			return inputJq.find(".fileInputDropArea");
		}

		static getFileInput(inputJq){
			return inputJq.find(".fileInputHiddenInput");
		}

		static getSelectedFileDisplay(inputJq){
			return inputJq.find(".fileInputSelectedFiles");
		}

		static updateInputFileDisplay(inputJq){
			let fileInput = FileInput.Input.getFileInput(inputJq);
			let fileDisplay = FileInput.Input.getSelectedFileDisplay(inputJq);

			let files = fileInput[0].files;

			console.log("Updating selected file display: ", files);
			fileDisplay.html("");

			Array.from(files).forEach((curFile) => {
				let newDisplay = $(`<div class="card selectedFileCard">
										<div class="card-header selectedFileCardHeader text-start">
											<button type="button" class="btn btn-outline-secondary btn-sm" title="Deselect file" onclick="FileInput.deselectFile(event);">`+Icons.remove+`</button>
											<span class="fileName"></span>
										</div>
									</div>`);
				//TODO:: remove button functionality
				newDisplay.find(".fileName").text(curFile.name);

				if(curFile.type.startsWith('image/')) {
					let newImage = $(`<img src="" class="card-img-bottom" alt=""/>`);
					newImage.attr("src", URL.createObjectURL(curFile));
					newImage.attr("alt", curFile.name);

					newDisplay.append(newImage);
				}

				fileDisplay.append(newDisplay);
			});

			//TODO: display input files in drop box
		}

		/**
		 *
		 * @param inputJq
		 * @param file
		 * @private
		 */
		static _addFile(inputJq, file) {
			console.log("Adding file(s) to input: ", inputJq, file);
			let fileInputJq = FileInput.Input.getFileInput(inputJq);
			let newDt = new DataTransfer();

			if (fileInputJq.prop("multiple")) {
				//just add
				Array.from(fileInputJq[0].files).forEach(curExistingFile => {
					newDt.items.add(curExistingFile);
				});

				if (file instanceof FileList) {
					file.forEach(curNewFile => {
						newDt.items.add(curNewFile);
					})
				} else {
					newDt.items.add(file);
				}
			} else {//just use one
				if (file instanceof FileList) {
					newDt.items.add(file[0]);
				} else {
					newDt.items.add(file);
				}
			}

			fileInputJq[0].files = newDt.files;

			FileInput.Input.updateInputFileDisplay(inputJq);
		}

		static initInput(inputJq) {
			let fileDropJs = FileInput.Input.getDrop(inputJq)[0];
			let fileInputJs = FileInput.Input.getFileInput(inputJq)[0];

			fileDropJs.onclick = () => fileInputJs.click();
			fileInputJs.onchange = () => FileInput.Input.updateInputFileDisplay(inputJq);

			// Drag & drop
			fileDropJs.ondragover = e => {
				e.preventDefault();
				fileDropJs.classList.add('over');
			};
			fileDropJs.ondragleave = () => fileDropJs.classList.remove('over');
			fileDropJs.ondrop = e => {
				e.preventDefault();
				fileDropJs.classList.remove('over');
				const f = e.dataTransfer.files;
				FileInput.Input._addFile(inputJq, f);
			};

			//
			// // Paste (works anywhere on the page) TODO:: rework, try just on input. maybe check to ensure is visible?
			// document.addEventListener('paste', e => {
			// 	for (const item of e.clipboardData.items) {
			// 		if (item.type.startsWith('image/')) {
			// 			showImage(item.getAsFile());
			// 		}
			// 	}
			// });
		}
	}

	static deselectFile(e){
		e.stopPropagation();
		let button = e.target;
		console.log("Deselecting file.", button);
		//TODO:: actually deselect
	}


	static {
		window.FileInput = this;

		console.log("Setting up file inputs on page.");

		let inputs = $(".fileInput");
		inputs.each(function (i, curInputJs) {
			console.debug("Current file input: ", curInputJs);
			let curInputJq = $(curInputJs);

			FileInput.Input.initInput(curInputJq);
		});

		console.log("Done setting up file inputs on page.");
	}
}
