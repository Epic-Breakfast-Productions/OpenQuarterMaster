import { expect, it } from 'vitest';
import policy from '../PRIVACY.md';
import { policyHtml } from '../src/ui/privacy';

it('shows every heading, row and list item of PRIVACY.md on the Privacy page', () => {
  const html = policyHtml(policy);
  const count = (pattern: RegExp) => (policy.match(pattern) ?? []).length;
  expect((html.match(/<h2>/g) ?? []).length).toBe(count(/^## /gm));
  // Each table row except the |---| lines under the headers.
  expect((html.match(/<tr>/g) ?? []).length).toBe(count(/^\|/gm) - count(/^\|\s*-/gm));
  expect((html.match(/<li>/g) ?? []).length).toBe(count(/^- /gm));
  expect(html).not.toContain('**');
  expect(html).not.toContain('Privacy policy</h');
});

it('escapes text and draws bold, lists and tables', () => {
  const html = policyHtml(
    '# Title\n\nSome **bold** <b>text</b>\nwrapped.\n\n## Part\n\n- one\n- two\n\n| A | B |\n| - | - |\n| x | **y** |',
  );
  expect(html).toBe(
    '<p>Some <strong>bold</strong> &lt;b&gt;text&lt;/b&gt; wrapped.</p><h2>Part</h2>' +
      '<ul><li>one</li><li>two</li></ul>' +
      '<table><thead><tr><th>A</th><th>B</th></tr></thead>' +
      '<tbody><tr><td>x</td><td><strong>y</strong></td></tr></tbody></table>',
  );
});
