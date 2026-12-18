// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { describeInvalidFields, errorText, statusWriter } from '../src/ui/rpc';

it('keeps messages the extension wrote and hides technical ones', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(errorText(new Error('Enter at least two characters.'))).toBe(
    'Enter at least two characters.',
  );
  expect(errorText(new TypeError("Cannot read properties of undefined (reading 'id')"), 'X')).toBe(
    'X (Error EXT-01)',
  );
  expect(
    errorText(new Error('Could not establish connection. Receiving end does not exist.'), 'X'),
  ).toBe('X (Error EXT-01)');
  expect(errorText('not an error', 'X')).toBe('X (Error EXT-01)');
});

it('writes errors to the alert region and other messages to the status region', () => {
  const status = document.createElement('p');
  const alert = document.createElement('p');
  const say = statusWriter(status, alert);
  say('Connection failed.', true);
  expect([status.textContent, alert.textContent]).toEqual(['', 'Connection failed.']);
  say('Linked.');
  expect([status.textContent, alert.textContent]).toEqual(['Linked.', '']);
});

it('describes invalid fields after a submit and clears the message once corrected', () => {
  document.body.innerHTML = '<form><input id="query" required /></form>';
  describeInvalidFields(document.body);
  const input = document.querySelector('input')!;
  document.querySelector('form')!.reportValidity();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  const message = document.getElementById(input.getAttribute('aria-describedby')!)!;
  expect(message.textContent).not.toBe('');

  input.value = 'pencils';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  expect(input.hasAttribute('aria-invalid')).toBe(false);
  expect(message.isConnected).toBe(false);
});
