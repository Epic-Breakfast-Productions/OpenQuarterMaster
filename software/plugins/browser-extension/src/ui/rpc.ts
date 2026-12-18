import { DEFAULT_SETTINGS, normalizeOrigin } from '../domain';
import { ERROR_HELP, errorCode } from '../errors';
import type { MessageType, Reply, Request } from '../messages';
import { extensionsPage } from './browser';

/**
 * Sends a message to the background and returns its answer (see src/messages.ts for each
 * message's fields and answer). The fields can be left out when a message has none.
 */
export async function rpc<K extends MessageType>(
  type: K,
  ...[data]: {} extends Request<K> ? [data?: Request<K>] : [data: Request<K>]
): Promise<Reply<K>> {
  const r = await chrome.runtime.sendMessage({ type, ...data });
  // The browser still runs an older background than this page: restart the extension so the
  // new one loads. The sidebar closes; reopening it and trying again then works.
  if (!r?.ok && r?.error?.startsWith('Unknown operation')) {
    chrome.runtime.reload();
    throw new Error(
      'The extension was updated and is restarting. Reopen it, then try again. (Error EXT-02)',
    );
  }
  if (!r?.ok)
    throw Object.assign(
      new Error(
        r?.error ??
          `The extension didn't respond. Turn it off and back on at ${extensionsPage()}, then try again. (Error EXT-03)`,
      ),
      { field: r?.field as string | undefined },
    );
  return r.data;
}
/**
 * The server address in a Server address box, checked. A box left empty is filled in with the
 * default server again, so it is always there to start from.
 */
export function typedOrigin(box: HTMLInputElement): string {
  box.value = box.value.trim() || DEFAULT_SETTINGS.origin;
  return normalizeOrigin(box.value);
}
/**
 * Shows a connection problem in red under its Connection settings input, opening Advanced if
 * the input is in there. The message is removed when the settings are drawn again.
 */
export function markSettingsField(id: string | undefined, message: string) {
  document.querySelectorAll('.field-error[id$="-problem"]').forEach((old) => {
    document.querySelector(`[aria-describedby="${old.id}"]`)?.removeAttribute('aria-invalid');
    old.remove();
  });
  const input = id && document.getElementById(id);
  if (!input) return;
  input.closest('details')?.setAttribute('open', '');
  const note = document.createElement('small');
  note.id = `${id}-problem`;
  note.className = 'field-error';
  note.innerHTML = errorHtml(message);
  (input.closest('label') ?? input).after(note);
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', note.id);
}
// Browser and Chrome messages that mean nothing to the person using the extension.
const TECHNICAL_MESSAGES =
  /Receiving end does not exist|Could not establish connection|Extension context invalidated|message port closed|No (tab|window) with id|Failed to fetch|NetworkError|Error in invocation/i;
/**
 * The message to show for an error. Programming errors and browser internals are replaced by
 * `fallback` (the original is logged for developers); messages the extension wrote are kept.
 */
export function errorText(
  e: unknown,
  fallback = 'Something went wrong. Try again, or turn the extension off and back on.',
): string {
  const technical =
    !(e instanceof Error) ||
    e instanceof TypeError ||
    e instanceof ReferenceError ||
    e instanceof SyntaxError ||
    e instanceof RangeError ||
    e instanceof DOMException ||
    TECHNICAL_MESSAGES.test(e.message);
  if (!technical) return e.message;
  console.error(e);
  return errorCode(fallback) ? fallback : `${fallback} (Error EXT-01)`;
}
/**
 * The Help page's explanation of an error code. Extension pages open it in their own app tab;
 * see openApp in sidebar.ts and the #help/CODE route in app.ts.
 */
const helpAddress = (code: string) => chrome.runtime.getURL(`app.html#help/${code}`);
/** An error message as HTML, with an underlined Read more link to its code's help. */
export function errorHtml(message: string): string {
  const code = errorCode(message);
  if (!code || !ERROR_HELP[code]) return esc(message);
  // The app page goes straight to the help; other pages open it in a new tab.
  const inApp = location.pathname.endsWith('/app.html');
  return `${esc(message)} <a class="read-more" href="${inApp ? `#help/${code}` : esc(helpAddress(code))}"${inApp ? '' : ' target="_blank" rel="noreferrer"'}>Read more<span class="sr-only"> about error ${code}</span></a>`;
}
/**
 * Writes a message into `status`, or into `alert` when it is an error. The alert region has
 * role="alert", so screen readers announce errors immediately instead of waiting. Errors with a
 * code link to their help.
 */
export function statusWriter(status: HTMLElement, alert: HTMLElement) {
  return (message: string, error = false) => {
    status.textContent = error ? '' : message;
    alert.innerHTML = error ? errorHtml(message) : '';
  };
}
let fieldErrors = 0;
/** Shows a field's validation message below it and links the two for screen readers. */
export function describeField(field: HTMLInputElement) {
  field.dataset.errorId ??= `field-error-${++fieldErrors}`;
  const id = field.dataset.errorId;
  let message = document.getElementById(id);
  if (field.validity.valid) {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    message?.remove();
    return;
  }
  if (!message) {
    message = document.createElement('small');
    message.id = id;
    message.className = 'field-error';
    // Inputs wrapped in a label get the message after the label, so checkbox text stays together.
    (field.closest('label') ?? field).after(message);
  }
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', id);
  message.textContent = field.validationMessage;
}
/**
 * Marks invalid form fields inside `root` once a submit finds them, and updates or clears the
 * message as the person corrects them.
 */
export function describeInvalidFields(root: HTMLElement) {
  // "invalid" does not bubble, so it is caught on the way down.
  root.addEventListener(
    'invalid',
    (event) => {
      const field = event.target as HTMLInputElement;
      // A closed drop-down would hide the field and its message.
      const closed = field.closest<HTMLDetailsElement>('details:not([open])');
      if (closed) closed.open = true;
      describeField(field);
    },
    true,
  );
  const update = (event: Event) => {
    const field = event.target as HTMLInputElement;
    if (field.hasAttribute('aria-invalid')) describeField(field);
  };
  root.addEventListener('input', update);
  root.addEventListener('change', update);
}
/** The page's element with this id, such as byId<HTMLInputElement>('origin'). */
export const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export const esc = (v: unknown) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
