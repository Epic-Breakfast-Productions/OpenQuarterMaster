$(function () {
	const form = document.getElementById("addEditConnectionForm");
	const type = form.elements.type;
	const $save = $('button[form="addEditConnectionForm"]');
	const $error = $("#connectionFormError");
	const $title = $("#addEditConnectionModalTitle");
	const $icon = $("#addEditConnectionModalIcon");
	const webhookDocs = {
		DISCORD: "https://docs.discord.com/developers/resources/webhook",
		SLACK: "https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/"
	};

	function webhookHosts() {
		return type.selectedOptions[0].dataset.hosts.split(",").filter(Boolean);
	}

	function updateFields() {
		const email = type.value === "EMAIL";
		const hosts = webhookHosts();
		$("#emailFields").prop({hidden: !email, disabled: !email});
		$("#webhookFields").prop({hidden: !hosts.length, disabled: !hosts.length});
		$("#webhookHelp")
			.attr("href", webhookDocs[type.value] ?? null)
			.text(hosts.length ? "Use an HTTPS URL from " + hosts.join(", ") + "." : "");
		$save.prop("disabled", !email && !hosts.length);
		$error.prop("hidden", true);
	}

	$(type).on("change", updateFields);
	updateFields();

	function addresses(value) {
		const list = value.split(",").map(address => address.trim()).filter(Boolean);
		return [...new Set(list)];
	}

	let saving = false;
	let connectionId = null;
	let loadRequest = null;
	$("#addEditConnectionModal").on("show.bs.modal", async event => {
		form.reset();
		connectionId = event.relatedTarget?.dataset.id ?? null;
		$("#webhookEditHelp").prop("hidden", !connectionId);
		$title.text(connectionId ? "Edit Connection" : "Add Connection");
		$icon.attr("class", connectionId ? "bi bi-pencil-fill" : "bi bi-plus-circle");
		updateFields();

		if (connectionId) {
			$save.prop("disabled", true);
			$(form.elements).prop("disabled", true);
			const request = $.ajax({
				url: form.action + "/" + connectionId,
				method: "GET",
				dataType: "json",
				timeout: 20000
			});
			loadRequest = request;
			let connection;
			try {
				connection = await request;
			} catch {
				if (loadRequest !== request) return;
				$error.text("Could not load the connection. Close and try again.").prop("hidden", false);
				return;
			}
			if (loadRequest !== request) return;
			loadRequest = null;
			$(form.elements).prop("disabled", false);
			const name = connection.name?.trim() || "";
			if (name) $title.text("Edit " + name);
			form.elements.name.value = name;
			form.elements.description.value = connection.description ?? "";
			form.elements.type.value = connection.type;

			if (connection.type === "EMAIL") {
				form.elements.destinations.value = (connection.destinations ?? []).join(", ");
				form.elements.cc.value = (connection.cc ?? []).join(", ");
				form.elements.bcc.value = (connection.bcc ?? []).join(", ");
			}
			updateFields();
		}
	}).on("hide.bs.modal", event => {
		if (saving) event.preventDefault();
		if (loadRequest) {
			loadRequest.abort();
			loadRequest = null;
			$(form.elements).prop("disabled", false);
		}
	});

	$(form).on("submit", async function (event) {
		event.preventDefault();
		if (saving || loadRequest) return;

		const data = Object.fromEntries(new FormData(form));
		data.name = data.name.trim();
		if (data.type === "EMAIL") {
			data.destinations = addresses(data.destinations);
			data.cc = addresses(data.cc);
			data.bcc = addresses(data.bcc);
		} else {
			const url = new URL(data.webhookUrl);
			if (url.protocol !== "https:" || !webhookHosts().includes(url.hostname) || url.username || url.password) {
				$error.text($("#webhookHelp").text()).prop("hidden", false);
				return;
			}
		}

		saving = true;
		$save.prop("disabled", true).text("Saving…");
		$error.prop("hidden", true);
		try {
			const saved = await $.ajax({
				url: connectionId ? form.action + "/" + connectionId : form.action,
				method: connectionId ? "PUT" : "POST",
				contentType: "application/json",
				timeout: 20000,
				dataType: "json",
				data: JSON.stringify(data)
			});
			if (!saved.id) throw new Error("Missing connection ID");
			form.reset();
			window.location.reload();
		} catch (error) {
			const message = [401, 403].includes(error.status) || error.status === 200
				? "Check your session and sign in again."
				: "Could not save the connection. Check the fields and try again.";
			$error.text(message).prop("hidden", false);
		} finally {
			saving = false;
			$save.prop("disabled", false).text("Save");
		}
	});
});
