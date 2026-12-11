import {PageUtility} from "../utilClasses/PageUtility.js";
import {Icons} from "../Icons.js";

/**
 * Class to handle inputs to a standardized file input.
 */
export class FileInput extends PageUtility {

	static Input = class {

		static inputFromInner(innerElementJq) {
			return innerElementJq.closest(".fileInput");
		}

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

			let i = 0;
			Array.from(files).forEach((curFile) => {
				let newDisplay = $(`<div class="card selectedFileCard">
										<div class="card-header selectedFileCardHeader text-start">
											<button type="button" class="btn btn-outline-secondary btn-sm" title="Deselect file" onclick="FileInput.deselectFile(event);">`+Icons.remove+`</button>
											<span class="fileName"></span>
										</div>
									</div>`);
				newDisplay.find(".fileName").text(curFile.name);
				newDisplay.find("button").attr("data-fileIndex", i++);

				if(curFile.type.startsWith('image/')) {
					let newImage = $(`<img src="" class="card-img-bottom" alt=""/>`);
					newImage.attr("src", URL.createObjectURL(curFile));
					newImage.attr("alt", curFile.name);

					newDisplay.append(newImage);
				}

				fileDisplay.append(newDisplay);
			});
		}

		/**
		 *
		 * @param inputJq
		 * @param file
		 * @private
		 */
		static addFile(inputJq, file) {
			console.log("Adding file(s) to input: ", inputJq, file);
			let fileInputJq = FileInput.Input.getFileInput(inputJq);
			let newDt = new DataTransfer();

			if (fileInputJq.prop("multiple")) {//just add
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

		static resetInput(inputJq){
			let fileInputJq = FileInput.Input.getFileInput(inputJq);
			console.log("Resetting file input: ", fileInputJq);
			let newDt = new DataTransfer();
			fileInputJq[0].files = newDt.files;
			FileInput.Input.updateInputFileDisplay(inputJq);
		}

		static initInput(inputJq) {
			let fileDropJs = FileInput.Input.getDrop(inputJq)[0];
			let fileInputJs = FileInput.Input.getFileInput(inputJq)[0];

			fileDropJs.onclick = () => fileInputJs.click();
			fileInputJs.onchange = () => FileInput.Input.updateInputFileDisplay(inputJq);
			fileInputJs.onreset = () => FileInput.Input.resetInput(inputJq);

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
				FileInput.Input.addFile(inputJq, f);
			};

		}
	}

	static deselectFile(e){
		e.stopPropagation();
		let buttonJq = $(e.currentTarget);
		let removingIndex = parseInt(buttonJq.attr("data-fileIndex"), 10);
		console.log("Deselecting file.", buttonJq, removingIndex);

		let inputJq = FileInput.Input.inputFromInner(buttonJq);
		let fileInputJq = FileInput.Input.getFileInput(inputJq);

		let newDt = new DataTransfer();

		let i = 0;
		Array.from(fileInputJq[0].files).forEach(curExistingFile => {
			if(removingIndex === i++){
				return
			}
			newDt.items.add(curExistingFile);
		});

		fileInputJq[0].files = newDt.files;
		FileInput.Input.updateInputFileDisplay(inputJq);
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

		// Paste (works anywhere on the page)
		document.addEventListener('paste', e => {
			let inputs = $(".fileInput:visible");

			if(inputs.length <= 0){
				return;
			}

			for (const clipboardItem of e.clipboardData.items) {
				if(clipboardItem.kind !== "file") {
					continue;
				}
				let file = clipboardItem.getAsFile();

				if(!file){
					continue;
				}

				inputs.each(function (i, curFileInputJs){
					FileInput.Input.addFile($(curFileInputJs), file);
				});
			}
		});

		console.log("Done setting up file inputs on page.");
	}
}
