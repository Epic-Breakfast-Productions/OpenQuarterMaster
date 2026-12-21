import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/domain';

const client = JSON.parse(readFileSync('public/oqm-browser-extension.json', 'utf8'));
const build = readFileSync('scripts/build.mjs', 'utf8');

it('matches the client ID built into the extension, with no secret', () => {
  expect(client.clientId).toBe(DEFAULT_SETTINGS.clientId);
  expect(client.publicClient).toBe(true);
  expect(client).not.toHaveProperty('secret');
  expect(client.attributes['pkce.code.challenge.method']).toBe('S256');
});

it('allows only the redirect addresses of the IDs in the build script', () => {
  // Chromium's ID is the start of the key's hash, written with a-p instead of 0-f.
  const key = Buffer.from(build.match(/key: '([^']+)'/)![1], 'base64');
  const chromiumId = createHash('sha256')
    .update(key)
    .digest('hex')
    .slice(0, 32)
    .replace(/./g, (digit) => String.fromCharCode(97 + parseInt(digit, 16)));
  // Firefox's is the hash of the add-on ID.
  const firefoxId = createHash('sha1')
    .update(build.match(/gecko: \{ id: '([^']+)'/)![1])
    .digest('hex');
  expect([...client.redirectUris].sort()).toEqual(
    [
      `https://${chromiumId}.chromiumapp.org/`,
      `https://${firefoxId}.extensions.allizom.org/`,
    ].sort(),
  );
});
