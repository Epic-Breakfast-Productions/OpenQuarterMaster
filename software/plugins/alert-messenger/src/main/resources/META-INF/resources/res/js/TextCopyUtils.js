async function copyText(button) {
	const $button = $(button);
	const $icon = $button.find("i");
	const text = $button.prev().text();
	if (!text) return;

	let copied = false;
	try {
		await navigator.clipboard.writeText(text);
		copied = true;
	} catch {
		// Clipboard access can be blocked by the browser.
	}

	const message = copied ? "Copied" : "Copy failed";
	$icon.attr("class", copied ? "bi bi-clipboard-check-fill" : "bi bi-exclamation-circle");
	$icon.attr("title", message);
	$button.attr("aria-label", message);

	clearTimeout($button.data("resetTimer"));
	const timer = setTimeout(() => {
		$icon.attr("class", "bi bi-clipboard-fill").attr("title", "Copy");
		$button.attr("aria-label", "Copy to Clipboard");
	}, 5000);
	$button.data("resetTimer", timer);
}
