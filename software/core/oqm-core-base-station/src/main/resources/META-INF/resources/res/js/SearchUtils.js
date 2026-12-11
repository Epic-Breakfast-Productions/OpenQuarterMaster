import {DselectUtils} from "./DselectUtils.js";
import {PageUtility} from "./utilClasses/PageUtility.js";
import {IdInput} from "./input/IdInput.js";

export class SearchUtils extends PageUtility {
	static mainPageSearch = $('#mainPageSearch');

	static hasMainPageSearch(){
		return SearchUtils.mainPageSearch.length === 1;
	}
	static paginationClick(formId, page) {
		console.log("Paginating. Form Id: \"" + formId, "\", page: " + page);
		let searchForm = $("#" + formId);

		searchForm.find('input[name="pageNum"]').val(page);

		searchForm.submit();
	}
	static fillInQueryForm(queryForm) {
		let getParams = new URLSearchParams(window.location.search);

		console.log("Filling in query form from page query.");
		{
			let formInputs = queryForm.find('input');
			formInputs.each(function (ind, formInput) {
				if (getParams.has(formInput.name)) {
					switch (formInput.type) {
						case "checkbox":
							if (getParams.has(formInput.name)) {
								formInput.checked = true;
							}
							break;
						default:
							$(formInput).val(getParams.get(formInput.name));
					}
				}
			});
		}
		{
			let formSelects = queryForm.find('select');
			formSelects.each(function (ind, formSelect) {
				let multi = formSelect.multiple;
				let value = (multi ? getParams.getAll(formSelect.name) : getParams.get(formSelect.name));

				if (getParams.has(formSelect.name)) {
					if (formSelect.classList.contains("dselect-select")) {
						DselectUtils.setValues($(formSelect), value);
					} else {
						$(formSelect).val(value);
					}
				}
			});
		}

		{
			let keywordAddButton = queryForm.find(".keywordAddButton");
			if (keywordAddButton) {
				getParams.getAll("keyword").forEach(function (curKeyword) {
					console.log("Keyword: " + curKeyword);
					keywordAddButton.trigger('click');
					queryForm.find(".keywordInputDiv").find(":input.keywordInput").last().val(curKeyword);
				});
			} else {
				console.log("no keywords in search");
			}
		}
		{
			let attributeAddButton = queryForm.find(".attributeAddButton");
			if (attributeAddButton) {
				let attKeys = getParams.getAll("attributeKey");
				let attVals = getParams.getAll("attributeValue");
				let attInputDiv = queryForm.find(".attInputDiv");

				attKeys.forEach(function (curKeyword, i) {
					console.log("attribute: " + curKeyword);
					attributeAddButton.trigger('click');
					attInputDiv.find(":input.attInputKey").last().val(curKeyword);
					attInputDiv.find(":input.attInputValue").last().val(attVals[i]);
				});
			} else {
				console.log("No attributes in search");
			}
		}
		{
			let capacityAddButton = queryForm.find(".capacityAddButton");
			if (capacityAddButton) {
				let capacities = getParams.getAll("capacity");
				let units = getParams.getAll("unit");
				let capacityInputDiv = queryForm.find(".capacityInputDiv");

				capacities.forEach(function (curCapacity, i) {
					let curUnit = units[i];
					console.log("Capacity: " + curCapacity + curUnit);
					capacityAddButton.trigger('click');
					capacityInputDiv.find(":input.capacityInput").last().val(curCapacity);
					capacityInputDiv.find(":input.unitSelect").last().val(curUnit);
				});
			} else {
				console.log("No attributes in search");
			}
		}

		{
			let idAddButton = queryForm.find(".idAddButton");
			if (idAddButton) {
				let ids = getParams.getAll("id");

				ids.forEach(function (curId, i) {
					console.log("id: " + curId);
					IdInput.addNewIdInput(idAddButton, curId);
				});
			} else {
				console.log("No ID's in search");
			}
		}

		console.log("DONE filling in query form from page query.");
	}

	static resetPageToOne(pageNumInputId) {
		console.log("page num input reset to 1");
		$("#" + pageNumInputId).val(1);
	}

	static resetSearch(queryFormJq){
		queryFormJq.find("input[name=pageNum").val(1);
		{
			let idIds = queryFormJq.find(".objectIdSearchIds");
			if (idIds) {
				idIds.html("");
			}
		}
		{
			let attributes = queryFormJq.find(".attInputDiv");
			if (attributes) {
				attributes.html("");
			}
		}
		{
			let keywords = queryFormJq.find(".keywordInputDiv");
			if (keywords) {
				keywords.html("");
			}
		}
	}

	static sortFieldClicked(clickedSortSelector, formId, field){
		console.log("Sort field clicked: ", clickedSortSelector, formId, field);

		let searchForm = $("#" + formId);
		let clickedSortSelectorJq = $(clickedSortSelector);

		if(clickedSortSelectorJq.children(".sortByFieldNotSelected").length){
			searchForm.find('input[name="sortBy"]').val(field);
			searchForm.find('input[name="sortType"]').val("ASCENDING");
		} else if(clickedSortSelectorJq.children(".sortByFieldAscending").length) {
			searchForm.find('input[name="sortBy"]').val(field);
			searchForm.find('input[name="sortType"]').val("DESCENDING");
		} else if(clickedSortSelectorJq.children(".sortByFieldDescending").length) {
			searchForm.find('input[name="sortBy"]').val("");
			searchForm.find('input[name="sortType"]').val("");
		}

		searchForm.submit();
	}

	static {
		window.SearchUtils = this;
		console.log("Initting search utils.");
		// TODO:: attach handlers to all search forms
		$(document).ready(function(){
			Main.processStart();
			if (SearchUtils.hasMainPageSearch()) {
				console.log("Filling in main search form from GET params")
				SearchUtils.fillInQueryForm(SearchUtils.mainPageSearch);
				// Search.mainPageSearch.submit();
			} else {
				console.log("Page has no main search to fill in.")
			}
			Main.processStop();
		});

		$(".pagingSearchForm").each(function (i, formJs) {
			let formJq = $(formJs);
			let pageNumInputId = formJq.find('input[name="pageNum"]').get(0).id;
			formJq.find(":input").each(function (i2, input) {
				if (input.name != "pageNum") {
					input.addEventListener('change', function () {
						SearchUtils.resetPageToOne(pageNumInputId);
					});
				}
			});
			formJs.addEventListener("reset", function (e) {
				SearchUtils.resetSearch($(e.target));
			});
		});

		console.log("Done initting search utils.");
	}
}

