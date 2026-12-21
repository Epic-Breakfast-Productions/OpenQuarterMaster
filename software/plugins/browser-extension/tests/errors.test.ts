// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_GROUPS, ERROR_HELP, errorCode } from '../src/errors';
import { errorHtml } from '../src/ui/rpc';

/** Every .ts file under src/. */
function sources(dir = 'src'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith('.ts')
        ? [join(dir, entry.name)]
        : [],
  );
}

describe('error codes', () => {
  it('explains every code used in the extension on the Help page', () => {
    const used = sources().flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/\(Error ([A-Z]+-\d{2})\)/g)].map((m) => m[1]),
    );
    expect(used.length).toBeGreaterThan(50);
    expect([...new Set(used)].filter((code) => !ERROR_HELP[code])).toEqual([]);
  });
  it('puts every code in a known group', () => {
    expect(Object.keys(ERROR_HELP).filter((code) => !(code.split('-')[0] in ERROR_GROUPS))).toEqual(
      [],
    );
  });
  it('finds the last code in a message', () => {
    expect(errorCode('Saved, but: no network. (Error CONN-01)')).toBe('CONN-01');
    expect(errorCode('Enter a name.')).toBeUndefined();
  });
  it('links a coded message to its help, and escapes it', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://id/${path}` },
    });
    const html = errorHtml('<b>Oops</b> (Error CONN-01)');
    expect(html).toContain('&lt;b&gt;Oops&lt;/b&gt;');
    expect(html).toMatch(/<a class="read-more" href="[^"]*#help\/CONN-01"[^>]*>Read more/);
    expect(errorHtml('Enter a name.')).toBe('Enter a name.');
  });
});
