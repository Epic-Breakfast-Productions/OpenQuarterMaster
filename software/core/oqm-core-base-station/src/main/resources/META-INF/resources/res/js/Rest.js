// import {SpinnerUtils} from "./SpinnerUtils.js";
import {PageMessageUtils} from "./PageMessageUtils.js";

export class Rest {
	static wholeBody = $('body');
	static webroot = Constants.rootPrefix;
	static apiRoot = Constants.rootPrefix + "/api";
	static passRoot = Constants.rootPrefix + "/api/passthrough";
	static pluginRoot = Constants.rootPrefix + "/api/passthrough/plugin";
	static componentRoot = Constants.rootPrefix + "/api/pageComponents";
	static csrfHeader = null;
	static csrfToken = null;

	static getCsrfHeader() {
		if(Rest.csrfHeader == null){
			Rest.csrfHeader = $('body').data('csrfh');
		}
		return Rest.csrfHeader;
	}
	static getCsrfToken() {
		if(Rest.csrfToken == null){
			Rest.csrfToken = $('body').data('csrft');
		}
		return Rest.csrfToken;
	}
	static addcsrf(data){
		if(data instanceof FormData){
			data.append("csrf-token", Rest.getCsrfToken());
		}
	}
	static buildErrorMessageFromResponse(response, statusMessage){
		let output = "";

		if(
			Object.prototype.hasOwnProperty.call(response, "responseJSON")
			&& (
				Object.prototype.hasOwnProperty.call(response.responseJSON, "displayMessage")
				|| Object.prototype.hasOwnProperty.call(response.responseJSON, "message")
				|| Object.prototype.hasOwnProperty.call(response.responseJSON, "details")
			)
		){
			if(Object.prototype.hasOwnProperty.call(response.responseJSON, "displayMessage")){
				output = response.responseJSON.displayMessage;
			} else if(Object.prototype.hasOwnProperty.call(response.responseJSON, "message")) {
				output = response.responseJSON.message;
			} else {
				output = response.responseJSON.details;
			}
		} else if(
			response.responseText
		){
			output = response.responseText;
		} else {
			output = statusMessage;
		}

		return output;
	}
	/**
	 *
	 * @param spinnerContainer The container to throw the spinner on top of.
	 * @param url Thr URL of the request
	 * @param timeout
	 * @param method
	 * @param data
	 * @param authorization
	 * @param extraHeaders
	 * @param async If this function should await the ajax promise before returning
	 * @param crossDomain
	 * @param returnType
	 * @param done Required, Function to call when the call is successful. Called with (data, status, xhr)
	 * @param fail Optional, Function to call when the call fails
	 * @param failMessagesDiv Null for no auto message display. String Jquery selector or Jquery object otherwise.
	 * @param failNoResponse
	 * @param failNoResponseCheckStatus
	 * @returns {jqXHR} the ajax promise from calling jquery ajax
	 */
	static async call(
		{
			spinnerContainer = Rest.wholeBody.get(0),
			url = null,
			timeout = (5 * 60 * 1000),
			method = 'GET',
			data = null,
			authorization = false,
			extraHeaders = {},
			async = true,
			crossDomain = false,
			returnType = "json",
			done = function(){
				console.debug("No actions specified.");
			},
			fail = function() {},
			failMessagesDiv = null,
			failNoResponse = null,
			failNoResponseCheckStatus = true,
			csrt = Rest.getCsrfToken()
		} = {}
	) {
		console.log("Making "+ method +" rest call to " + url);
		Main.processStart("REST call to " + url, spinnerContainer);

		let ajaxOps = {
			url: url,
			method: method,
			timeout: timeout,
			dataType: returnType
		};

		if (data != null) {
			if (data instanceof FormData) {
				ajaxOps.cache = false;
				ajaxOps.contentType = false;
				ajaxOps.processData = false;

				Rest.addcsrf(data);

				ajaxOps.data = data;

				console.log("Sending form data.");
			} else {
				ajaxOps.contentType = "application/json; charset=UTF-8";
				ajaxOps.dataType = 'json';
				ajaxOps.data = JSON.stringify(data);
				console.log("Sending json data: ", data);
			}
		}

		// if (authorization) {
		// 	extraHeaders = {
		// 		...extraHeaders,
		// 		...{Authorization: "Bearer " + authorization}
		// 	}
		// }
		if (crossDomain) {
			ajaxOps = {
				...ajaxOps,
				...{CORS: true}
			}
			extraHeaders = {
				...extraHeaders,
				...{'Access-Control-Allow-Origin': "*"},
			}
		}

		if(csrt){
			let csrfHeaders = {}
			csrfHeaders[Rest.getCsrfHeader()] = csrt;
			extraHeaders = {
				...extraHeaders,
				...csrfHeaders
			}
		}

		ajaxOps.headers = extraHeaders;

		console.log("Calling with headers: ", ajaxOps.headers);
		console.debug("Full request object: ", ajaxOps);

		let ajaxPromise = $.ajax(ajaxOps)
			.done(function (data, status, xhr) {
				console.log("Got successful response from " + url + " (trace id: " + xhr.getResponseHeader("traceId") + "): ", data);
				try{
					done(data, status, xhr);
				} catch (e){
					console.error("Done func failed: " + e);
					throw e;
				}
			}).fail(function (data, status, statusStr) {
				console.warn("Request failed to " + url + " (trace id: " + data.getResponseHeader("traceId") + ")(status: "+status+", message: "+statusStr+"): ",  data);

				if(failMessagesDiv != null){
					if(String(failMessagesDiv) === failMessagesDiv){
						failMessagesDiv = $(failMessagesDiv);
					}
					PageMessageUtils.addMessageToDiv(
						failMessagesDiv,
						"danger",
						Rest.buildErrorMessageFromResponse(data, statusStr),
						"Action Failed",
						null,
						JSON.stringify(data)
					);
				}

				var response = data.responseJSON;
				if (data.status == 0) { // no response from server
					if (failNoResponseCheckStatus) {
						//getServerStatus();
					}
					console.info("Failed due to lack of connection to server.");
					if (failNoResponse != null) {
						failNoResponse(data);
					} else {
						PageMessageUtils.addMessage(
							"danger",
							"Try refreshing the page, or wait until later. Contact the server operators for help and details.",
							"Failed to connect to server."
						);
					}
				} else {
					fail(data);
				}
			}).always(function () {
				Main.processStop("REST call to " + url, spinnerContainer);
			});

		if (!async) {
			await ajaxPromise;
		}
		return ajaxPromise;
	}
	static {
		window.Rest = this;
	}
}
