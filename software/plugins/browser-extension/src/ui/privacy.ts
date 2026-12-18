// The full page's Privacy page: PRIVACY.md itself, bundled as text, so the two never differ.
import policy from '../../PRIVACY.md';
import { esc } from './rpc';

/** Bold text, the only inline formatting PRIVACY.md uses. Takes text already escaped. */
const inline = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
/** A table row's cells. */
const cells = (row: string) =>
  row
    .slice(1, -1)
    .split('|')
    .map((cell) => inline(esc(cell.trim())));

/**
 * The Markdown PRIVACY.md uses as HTML: ## headings, paragraphs, "- " lists and tables. Its
 * "# " title is left out, since the page has its own.
 */
export function policyHtml(markdown: string): string {
  const html: string[] = [];
  for (const block of markdown.trim().split(/\n\s*\n/)) {
    const lines = block.trim().split('\n');
    if (lines[0].startsWith('# ')) continue;
    if (lines[0].startsWith('## ')) html.push(`<h2>${inline(esc(lines[0].slice(3)))}</h2>`);
    else if (lines[0].startsWith('- '))
      html.push(`<ul>${lines.map((l) => `<li>${inline(esc(l.slice(2)))}</li>`).join('')}</ul>`);
    else if (lines[0].startsWith('|')) {
      // The second line is the |---| row under the header.
      const [head, , ...rows] = lines;
      const row = (line: string, tag: string) =>
        `<tr>${cells(line)
          .map((cell) => `<${tag}>${cell}</${tag}>`)
          .join('')}</tr>`;
      html.push(
        `<table><thead>${row(head, 'th')}</thead><tbody>${rows.map((r) => row(r, 'td')).join('')}</tbody></table>`,
      );
    } else html.push(`<p>${inline(esc(lines.join(' ')))}</p>`);
  }
  return html.join('');
}

/** The Privacy page. */
export const privacy = () =>
  `<section class="card setting-card privacy-policy">${policyHtml(policy)}</section>`;
