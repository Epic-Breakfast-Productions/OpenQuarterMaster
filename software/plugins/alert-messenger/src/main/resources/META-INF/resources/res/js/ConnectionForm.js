$(function () {
	const form = document.getElementById("addEditConnectionForm");
	const type = form.elements.type;
	const $save = $('button[form="addEditConnectionForm"]');
	const $error = $("#connectionFormError");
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
	$("#addEditConnectionModal").on("show.bs.modal", () => {
		form.reset();
		updateFields();
	}).on("hide.bs.modal", event => {
		if (saving) event.preventDefault();
	});

	$(form).on("submit", async function (event) {
		event.preventDefault();
		if (saving) return;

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
			const created = await $.ajax({
				url: form.action, method: "POST", contentType: "application/json", timeout: 20000, dataType: "json", data: JSON.stringify(data)
			});
			if (!created.id) throw new Error("Missing connection ID");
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
