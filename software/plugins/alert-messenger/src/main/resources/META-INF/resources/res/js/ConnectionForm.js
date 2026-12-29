$(function () {
	const addForm = document.getElementById("addConnectionForm");
	const editForm = document.getElementById("editConnectionForm");
	const $addError = $("#addConnectionError");
	const $editError = $("#editConnectionError");
	const type = addForm.elements.type;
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
		$('button[form="addConnectionForm"]').prop("disabled", !email && !hosts.length);
		$addError.prop("hidden", true);
	}

	$(type).on("change", updateFields);
	$("#addConnectionModal").on("show.bs.modal", () => {
		addForm.reset();
		updateFields();
	});

	function addresses(value) {
		const list = value.split(",").map(address => address.trim()).filter(Boolean);
		return [...new Set(list)];
	}

	$(addForm).on("submit", event => {
		event.preventDefault();
		const data = Object.fromEntries(new FormData(addForm));
		data.name = data.name.trim();
		if (data.type === "EMAIL") {
			data.destinations = addresses(data.destinations);
			data.cc = addresses(data.cc);
			data.bcc = addresses(data.bcc);
		} else {
			const url = new URL(data.webhookUrl);
			if (url.protocol !== "https:" || !webhookHosts().includes(url.hostname) || url.username || url.password) {
				$addError.text($("#webhookHelp").text()).prop("hidden", false);
				return;
			}
		}
		save(addForm, "POST", addForm.action, data, $addError);
	});

	let connection;
	$("#editConnectionModal").on("show.bs.modal", event => {
		const id = event.relatedTarget?.dataset.id;
		const row = document.getElementById("connection-" + id);
		if (!row) {
			event.preventDefault();
			return;
		}

		connection = row.dataset;
		const name = connection.name.trim();
		$("#editConnectionModalTitle").text(name ? "Edit " + name : "Edit Connection");
		const email = connection.type === "EMAIL";
		$("#webhookEditHelp").prop("hidden", email);
		$("#editEmailFields").prop({hidden: !email, disabled: !email});
		editForm.elements.name.value = name;
		editForm.elements.description.value = connection.description;
		editForm.elements.destinations.value = connection.destinations ?? "";
		editForm.elements.cc.value = connection.cc ?? "";
		editForm.elements.bcc.value = connection.bcc ?? "";
		$editError.prop("hidden", true);
		$('button[form="editConnectionForm"]').prop("disabled", false);
	});

	$(editForm).on("submit", event => {
		event.preventDefault();
		const data = {};
		const name = editForm.elements.name.value.trim();
		const description = editForm.elements.description.value;
		if (name !== connection.name.trim()) data.name = name;
		if (description !== connection.description) data.description = description;

		if (connection.type === "EMAIL") {
			for (const field of ["destinations", "cc", "bcc"]) {
				const current = addresses(editForm.elements[field].value);
				const original = addresses(connection[field]);
				if (current.join(",") !== original.join(",")) {
					data[field] = current;
				}
			}
		}

		save(editForm, "PATCH", editForm.action + "/" + connection.id, data, $editError);
	});

	let saving = false;
	$("#addConnectionModal, #editConnectionModal").on("hide.bs.modal", event => {
		if (saving) event.preventDefault();
	});

	async function save(form, method, url, data, $error) {
		if (saving) return;
		saving = true;
		const $save = $('button[form="' + form.id + '"]');
		$save.prop("disabled", true).text("Saving…");
		$error.prop("hidden", true);
		try {
			const saved = await $.ajax({
				url,
				method,
				contentType: "application/json",
				timeout: 20000,
				dataType: "json",
				data: JSON.stringify(data)
			});
			if (!saved.id) throw new Error("Missing connection ID");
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
	}
});
