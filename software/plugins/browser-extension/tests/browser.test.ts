import { expect, it } from 'vitest';
import { browserName, extensionsPage } from '../src/ui/browser';

const chromeAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';

it('names each supported browser', () => {
  expect(browserName({ navigator: { userAgent: chromeAgent } })).toBe('Chrome');
  expect(browserName({ navigator: { userAgent: chromeAgent, brave: {} } })).toBe('Brave');
  expect(browserName({ navigator: { userAgent: `${chromeAgent} OPR/126.0.0.0` } })).toBe('Opera');
  expect(browserName({ opr: {}, navigator: { userAgent: chromeAgent } })).toBe('Opera');
  expect(
    browserName({
      navigator: { userAgent: chromeAgent, userAgentData: { brands: [{ brand: 'Brave' }] } },
    }),
  ).toBe('Brave');
  expect(browserName({ navigator: { userAgent: `${chromeAgent} Edg/141.0.0.0` } })).toBe('Edge');
  expect(browserName({ browser: { runtime: { getBrowserInfo: () => {} } } })).toBe('Firefox');
});

it("points to the browser's own extensions page", () => {
  expect(extensionsPage('Chrome')).toBe('chrome://extensions');
  expect(extensionsPage('Brave')).toBe('brave://extensions');
  expect(extensionsPage('Opera')).toBe('opera://extensions');
  expect(extensionsPage('Edge')).toBe('edge://extensions');
  expect(extensionsPage('Firefox')).toBe('about:addons');
});
