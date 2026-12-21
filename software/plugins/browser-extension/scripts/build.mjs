import { build } from 'esbuild';
import { mkdir, cp, readFile, writeFile } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
// The version people see comes from package.json, so it is changed in one place.
const { version } = JSON.parse(await readFile('package.json', 'utf8'));

// Store files (src/stores/*.jsonc) are bundled as text and read by parseStoreFile, and
// PRIVACY.md as text for the full page's Privacy page.
const loader = { '.jsonc': 'text', '.md': 'text' };
// The store list lives in src/adapters/built-in.ts. Load it here so a new store needs no manifest edit.
const registry = await build({
  entryPoints: ['src/adapters/index.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  loader,
});
const { adapters } = await import(
  'data:text/javascript;base64,' + Buffer.from(registry.outputFiles[0].text).toString('base64')
);

await build({
  entryPoints: {
    background: 'src/background.ts',
    content: 'src/content.ts',
    app: 'src/ui/app.ts',
    sidebar: 'src/ui/sidebar.ts',
    theme: 'src/ui/theme-boot.ts',
    // Teach this store's page side, injected only while someone is teaching.
    picker: 'src/teach/picker.ts',
  },
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  target: ['chrome121', 'firefox128'],
  minify: true,
  legalComments: 'none',
  loader,
});
await cp('public', 'dist', { recursive: true });
// One manifest for every browser: each ignores the others' keys. Chrome and Brave use
// service_worker, side_panel and sidePanel; Firefox uses background.scripts, sidebar_action and
// gecko settings. Opera's sidePanel does not show the panel, so the background makes the sidebar its
// toolbar popup there.
await writeFile(
  'dist/manifest.json',
  JSON.stringify(
    {
      manifest_version: 3,
      // Public key that gives every unpacked copy the same ID in Chromium browsers, and so the
      // same Keycloak redirect address. Firefox ignores it and uses browser_specific_settings.
      key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2rOIFTyD74LiTFx36K4J7Su9ACzKCcZjmTS5y1Pv48BySSUsQNOfL2g9RpGLmI7dv6s44bsZwmg1wHDLk7dJ3bHno1omoT+83yi3PqoePhgHO0m2ZXDCHMajB+b6yZ5+UfPnsoquetXGgTesngEQdZVD4ZqAX1eale+90MUJ3eNa+L2du43uwZr8m67nRVSfX3bgNbnMnk1dsn+EvPAtTTWypblMYfMyIV5/val5G0YNchtdUHoAD4KbTF+xcsKq2btaNwaSC1Y4Eh0NXAZhVriNapyOiUhlbKCpLC+prizSHrkUbzNd0iL5hNHUHxt0cnr+EdkZ4pZrWF6g39od2QIDAQAB',
      name: 'OQM Browser Extension',
      version,
      minimum_chrome_version: '121',
      description:
        'Check OQM stock while you shop, link products to items, and review incoming purchases.',
      permissions: [
        'storage',
        'alarms',
        'activeTab',
        'sidePanel',
        'contextMenus',
        'scripting',
        'identity',
      ],
      // Store image hosts let the background worker download product images to save in OQM.
      host_permissions: ['https://10.1.6.27/*', ...adapters.flatMap((a) => a.imagePatterns)],
      // Asked for only when needed: to add a store, or use an OQM server at another address.
      optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
      background: { service_worker: 'background.js', scripts: ['background.js'] },
      icons: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png',
        48: 'icons/icon-48.png',
        128: 'icons/icon-128.png',
      },
      action: {
        default_title: 'Open the OQM inventory sidebar',
        default_icon: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' },
      },
      // No suggested keys: shortcuts are opt-in. Users set them at chrome://extensions/shortcuts,
      // or in Firefox's Add-ons Manager under Manage Extension Shortcuts.
      commands: {
        'toggle-sidebar': { description: 'Open or close the inventory sidebar' },
        'toggle-app': { description: "Open or close the extension's full page" },
      },
      options_ui: { page: 'app.html', open_in_tab: true },
      side_panel: { default_path: 'sidebar.html' },
      sidebar_action: {
        default_panel: 'sidebar.html',
        default_title: 'OQM inventory',
        default_icon: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' },
      },
      content_scripts: [
        {
          matches: adapters.flatMap((a) => a.matchPatterns),
          js: ['content.js'],
          run_at: 'document_idle',
        },
      ],
      // No web_accessible_resources: websites must not be able to load or frame extension pages.
      content_security_policy: {
        extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'",
      },
      browser_specific_settings: {
        gecko: { id: 'oqm-browser-extension@openquartermaster', strict_min_version: '128.0' },
      },
    },
    null,
    2,
  ),
);
console.log(
  'Chrome, Brave, Opera: load dist as an unpacked extension. Firefox: load dist/manifest.json in about:debugging.',
);
