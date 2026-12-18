import { compileRule } from '../adapters/file-store';
import { priceText, text } from '../adapters/page-utils';
import { selectAll } from '../adapters/select';
import type { UrlRule } from '../adapters/store-file';
import { recognizeItem } from '../recognition/item-page';
import { meta } from '../recognition/page-facts';
import { idFromUrl } from '../recognition/site-profiles';
import { lineAround, rowXPaths, snap, xpathsFor, type Kind } from './xpath';

/**
 * Teach this store's helper inside the store's page, injected by the sidebar only while someone
 * is teaching (see src/ui/teach.ts). It highlights what the mouse is over and reports what was
 * clicked as selectors. Clicks are stopped while picking, so links on the page don't navigate.
 */

export type { Kind };
export type PickRequest = {
  type: 'TEACH_PICK';
  /** element: one thing. row: two products in a list. line: one line of an order. */
  what: 'element' | 'row' | 'line';
  kind?: Kind;
  /** What to tell the person to click. */
  prompt: string;
  /** Pick inside the box these find (a result row or order line); selectors are then relative. */
  scope?: string[];
  /**
   * Which links name a product (the draft's productId.fromUrl). Without them, an order line is
   * found from the product link clicked in it (see linksLike).
   */
  idRules?: UrlRule[];
};
export type CheckRequest = {
  type: 'TEACH_CHECK';
  fields: Record<string, { xpaths: string[]; kind?: Kind; scope?: string[] }>;
};

const MARK = 'oqm-teach';
const flag = globalThis as { oqmTeach?: boolean };

/** The value a field shows: a picture's address, a price put back together, or its text. */
function valueOf(el: Element | null, kind: Kind = 'text'): string {
  if (!el) return '';
  if (kind === 'image') {
    const img = el.matches('img') ? el : el.querySelector('img');
    return img?.getAttribute('src') || img?.getAttribute('data-src') || '';
  }
  const field = el as HTMLInputElement;
  const raw = el.matches('input, select')
    ? field.value
    : kind === 'price'
      ? priceText(el)
      : text(el);
  return raw.slice(0, 200);
}
/** The first box `scope` finds, or the page. */
function scopeOf(scope: string[] | undefined, around?: Element): ParentNode {
  if (!scope?.length) return document;
  const boxes = scope.flatMap((xpath) => selectAll(document, xpath));
  return (around ? boxes.find((box) => box.contains(around)) : boxes[0]) ?? document;
}
function isProductLink(rules: UrlRule[] | undefined) {
  const compiled = { id: (rules ?? []).map(compileRule) };
  return (a: Element) => {
    try {
      const url = new URL(a.getAttribute('href') ?? '', location.href);
      return url.hostname === location.hostname && !!idFromUrl(compiled, url);
    } catch {
      return false;
    }
  };
}

/**
 * Links shaped like `model`, a product link clicked before the store's product addresses are
 * known: the same site, and a path with as many parts, starting the same way. Other products'
 * links in an order match it; links such as "Buy again" or "Write a review" usually don't.
 */
function linksLike(model: Element) {
  const shape = (url: URL) => {
    const parts = url.pathname.split('/').filter(Boolean);
    return `${url.hostname} ${parts.length} ${parts[0] ?? ''}`;
  };
  const target = shape(new URL(model.getAttribute('href') ?? '', location.href));
  return (a: Element) => {
    try {
      return shape(new URL(a.getAttribute('href') ?? '', location.href)) === target;
    } catch {
      return false;
    }
  };
}

/** The outline under the mouse, and the banner saying what to click. */
function overlay() {
  const host = document.createElement('div');
  host.id = MARK;
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent =
    ':host{all:initial}div{position:fixed;pointer-events:none;z-index:2147483647}.hover{outline:3px solid #b35e28;background:#b35e2822;border-radius:3px}.done{outline:3px solid #4e7a32;background:#94b17b33;border-radius:3px}.banner{top:12px;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:10px;background:#101115;color:#fefbf8;font:600 14px/1.4 system-ui;box-shadow:0 6px 24px #0005;max-width:90vw}';
  const banner = document.createElement('div');
  banner.className = 'banner';
  const hover = document.createElement('div');
  hover.className = 'hover';
  shadow.append(style, hover, banner);
  document.documentElement.append(host);
  const place = (box: HTMLElement, el: Element | null) => {
    const r = el?.getBoundingClientRect();
    box.hidden = !r;
    if (r)
      Object.assign(box.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      });
  };
  return {
    say: (message: string) => (banner.textContent = `OQM: ${message} · Esc to cancel`),
    hover: (el: Element | null) => place(hover, el),
    /** Keeps a green outline on something already picked. */
    keep: (el: Element) => {
      const done = document.createElement('div');
      done.className = 'done';
      shadow.append(done);
      place(done, el);
    },
    remove: () => host.remove(),
  };
}

/** Lets text be highlighted anywhere on the page while picking, even links and prices. */
const SELECTABLE_CSS =
  '*{user-select:text!important;-webkit-user-select:text!important;-webkit-user-drag:none!important}';

let cancelPick: (() => void) | null = null;
/**
 * Waits for the person to click one thing per prompt, then reports them; null if cancelled.
 * With a `preview`, the outline shows what a click there will really pick (see snap), and the
 * banner shows its value, before the person clicks.
 * With `selectable`, the person can instead highlight just the text they mean: the pick is then
 * the smallest box holding the highlight, and `text` is exactly what was highlighted.
 */
function clicks(
  prompts: string[],
  preview?: { shape: (el: Element) => Element; value: (el: Element) => string },
  selectable = false,
): Promise<{ els: Element[]; text: string } | null> {
  cancelPick?.();
  const marks = overlay();
  const picked: Element[] = [];
  marks.say(prompts[0]);
  const style = document.createElement('style');
  style.textContent = SELECTABLE_CSS;
  if (selectable) {
    document.documentElement.append(style);
    getSelection()?.removeAllRanges();
  }
  return new Promise((resolve) => {
    const target = (event: Event) => {
      const el = event.composedPath()[0];
      return el instanceof Element && !el.closest(`#${MARK}`) ? el : null;
    };
    let pointed: Element | null = null;
    const move = (event: Event) => {
      const el = target(event);
      if (el === pointed) return;
      pointed = el;
      const shaped = el && preview ? preview.shape(el) : el;
      marks.hover(shaped);
      if (shaped && preview) {
        const value = preview.value(shaped).slice(0, 60);
        marks.say(`${prompts[picked.length]}${value ? ` · will pick: ${value}` : ''}`);
      }
    };
    // The page never sees the presses. When highlighting is allowed they still reach the
    // browser (no preventDefault), so dragging highlights text instead of doing nothing.
    const block = (event: Event) => {
      if (!event.isTrusted || !target(event)) return;
      if (!selectable || event.type === 'click' || event.type === 'dragstart')
        event.preventDefault();
      event.stopImmediatePropagation();
    };
    const click = (event: Event) => {
      const el = target(event);
      if (!event.isTrusted || !el) return;
      block(event);
      picked.push(el);
      marks.keep(el);
      if (picked.length < prompts.length) return void marks.say(prompts[picked.length]);
      finish({ els: picked, text: '' });
    };
    /** A finished highlight is the pick. */
    const highlight = (event: Event) => {
      block(event);
      const selection = getSelection();
      const highlighted = selection?.toString().trim() ?? '';
      if (!selection?.rangeCount || !highlighted) return;
      const node = selection.getRangeAt(0).commonAncestorContainer;
      const el = node instanceof Element ? node : node.parentElement;
      selection.removeAllRanges();
      if (!el || el.closest(`#${MARK}`)) return;
      // The click that follows this mouseup must not reach the page (it could follow a link).
      const swallow = (e: Event) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 500);
      finish({ els: [el], text: highlighted.slice(0, 200) });
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(null);
    };
    const events = ['pointerdown', 'mousedown', 'pointerup', 'dragstart'] as const;
    const up = selectable ? highlight : block;
    function finish(result: { els: Element[]; text: string } | null) {
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('mouseup', up, true);
      for (const name of events) document.removeEventListener(name, block, true);
      marks.remove();
      style.remove();
      cancelPick = null;
      resolve(result);
    }
    cancelPick = () => finish(null);
    document.addEventListener('mousemove', move, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('mouseup', up, true);
    for (const name of events) document.addEventListener(name, block, true);
  });
}

/** Handles one pick: returns selectors for what was clicked, and what it shows. */
async function pick(request: PickRequest) {
  const isLink = isProductLink(request.idRules);
  if (request.what === 'row') {
    const picked = await clicks([request.prompt, 'Now click a different product in the list']);
    if (!picked) return null;
    const { rows } = rowXPaths(picked.els[0], picked.els[1]);
    const count = rows[0] ? selectAll(document, rows[0]).length : 0;
    return { xpaths: rows, count };
  }
  const kind = request.kind;
  const selectable = request.what === 'element' && kind !== 'image';
  const picked = await clicks(
    [selectable ? `${request.prompt}, or highlight just the part you want` : request.prompt],
    request.what === 'element'
      ? { shape: (el) => snap(el, kind), value: (el) => valueOf(el, kind) }
      : undefined,
    selectable,
  );
  if (!picked) return null;
  const [clicked] = picked.els;
  if (request.what === 'line') {
    // Before product addresses are known, the line is found from the product link clicked.
    const link = request.idRules?.length ? null : clicked.closest('a[href]');
    if (!request.idRules?.length && !link) return { xpaths: [], value: '', link: '' };
    const found = lineAround(clicked, link ? linksLike(link) : isLink);
    const href = link ? new URL(link.getAttribute('href') ?? '', location.href).href : undefined;
    if (!found) return { xpaths: [], value: '', link: href };
    return { xpaths: found.xpaths, value: valueOf(found.line).slice(0, 80), link: href };
  }
  // Every box from the click up to the page, and where the snapped pick sits among them, so
  // Wider and Narrower in the sidebar can move from there.
  const chain: Element[] = [];
  for (let up: Element | null = clicked; up && up !== document.body; up = up.parentElement)
    chain.push(up);
  // A highlight is already exactly what the person meant, so it is not snapped.
  const snapped = picked.text ? clicked : snap(clicked, request.kind);
  last = { chain, at: Math.max(0, chain.indexOf(snapped)), request, text: picked.text };
  if (!chain.includes(snapped)) chain.unshift(snapped); // A picture or field inside the click.
  return describe();
}
/**
 * The latest element pick, for Wider and Narrower. `text` is what was highlighted, if anything:
 * the value of the pick until Wider moves out from the highlighted box.
 */
let last: { chain: Element[]; at: number; request: PickRequest; text: string } | null = null;
/**
 * A highlight's value. A whole price highlighted reads like a clicked one, so raised cents
 * ("$19⁵⁰") come out as $19.50 rather than the highlight's "$1950".
 */
function highlightValue(el: Element, highlighted: string, kind: Kind | undefined): string {
  const squash = (s: string) => s.replace(/\s+/g, '');
  return kind === 'price' && squash(text(el)) === squash(highlighted)
    ? valueOf(el, kind)
    : highlighted;
}
/** Selectors and value for the latest pick, as it stands now. */
function describe() {
  const { chain, at, request, text: highlighted } = last!;
  const el = chain[at];
  const scope = scopeOf(request.scope, el);
  // A box wider than the row being picked in is never part of that row.
  const inScope = scope === document || (scope as Element).contains(el);
  flash(el);
  // The nearest box with more to say than the pick itself, for a label kept beside it.
  let around = el.parentElement;
  while (around && around !== document.body && text(around) === text(el))
    around = around.parentElement;
  return {
    xpaths: inScope ? xpathsFor(el, scope) : [],
    value:
      highlighted && at === 0
        ? highlightValue(el, highlighted, request.kind)
        : valueOf(el, request.kind),
    // The text around a number, which may hold its label ("Order #" in a box of its own).
    context: text(around ?? el).slice(0, 200),
    wider: at < chain.length - 1,
    narrower: at > 0,
  };
}
/** Moves the latest pick out to the box around it (1) or back in toward the click (-1). */
function adjust(step: number) {
  if (!last) throw new Error('Pick something first.');
  last.at = Math.min(last.chain.length - 1, Math.max(0, last.at + step));
  return describe();
}
/** Briefly outlines what is now picked, so the person sees what Wider or Narrower chose. */
function flash(el: Element) {
  const marks = overlay();
  marks.keep(el);
  setTimeout(marks.remove, 1500);
}
/** For each field, the first selector that shows something on this page, and every one that did. */
function check(request: CheckRequest) {
  const result: Record<string, { value: string; worked: string[] }> = {};
  for (const [name, field] of Object.entries(request.fields)) {
    const scope = scopeOf(field.scope);
    const worked = field.xpaths.filter((xpath) =>
      valueOf(selectAll(scope, xpath)[0] ?? null, field.kind),
    );
    result[name] = {
      worked,
      value: worked[0] ? valueOf(selectAll(scope, worked[0])[0], field.kind) : '',
    };
  }
  return result;
}
/**
 * What the page says about itself, and what the extension already reads from it. Not the
 * picture: the person always picks that themselves.
 */
function page() {
  let auto = null;
  try {
    auto = recognizeItem(document, new URL(location.href))?.product ?? null;
  } catch {
    /* Nothing read automatically. */
  }
  return {
    url: location.href,
    siteName: meta(document, 'og:site_name') ?? '',
    auto: auto && { title: auto.title, price: auto.priceText ?? '' },
  };
}

if (!flag.oqmTeach) {
  flag.oqmTeach = true;
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type === 'TEACH_PAGE') return void reply({ ok: true, data: page() });
    if (message?.type === 'TEACH_CHECK') return void reply({ ok: true, data: check(message) });
    if (message?.type === 'TEACH_STOP') return void cancelPick?.();
    if (message?.type === 'TEACH_ADJUST') {
      try {
        return void reply({ ok: true, data: adjust(message.step === -1 ? -1 : 1) });
      } catch (e) {
        return void reply({ ok: false, error: String((e as Error).message) });
      }
    }
    if (message?.type !== 'TEACH_PICK') return;
    pick(message as PickRequest)
      .then((data) => reply({ ok: true, data }))
      .catch((e) => reply({ ok: false, error: String(e?.message ?? e) }));
    return true;
  });
}
