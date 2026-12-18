// Each page's title, and the index of settings that Search settings finds.
import { esc } from './rpc';
import { colorGroups } from './theme';

export const PAGE_TITLES: Record<string, string> = {
  review: 'Purchase Inbox',
  preferences: 'User Preferences',
  stores: 'Stores',
  data: 'Local Data',
  privacy: 'Privacy Policy',
  settings: 'Connection Settings',
  // The ? under the menu, and Help in the sidebar's quick settings.
  help: 'Help',
  // Not in the menu: reached from the purchase inbox when a captured receipt needs completing.
  manual: 'Add a Receipt',
};
/**
 * Every setting Search settings can find: its name, its page (and Connection settings tab), the
 * control to show, and other words people use for it. Add new settings here.
 */
type SettingEntry = { name: string; page: string; target: string; tab?: string; aliases?: string };
export const SETTINGS_INDEX: SettingEntry[] = [
  {
    name: 'How to use this extension (Advanced)',
    page: 'settings',
    target: '[name="connection-mode"]:checked',
    aliases: 'offline local only without oqm sign in method account type',
  },
  {
    name: 'Server address',
    page: 'settings',
    target: '#origin',
    aliases: 'url host domain oqm address server link ip',
  },
  {
    name: 'Sign in',
    page: 'settings',
    target: '#settings-form [type="submit"]',
    aliases: 'log in login logon connect account',
  },
  {
    name: 'Default OQM database',
    page: 'settings',
    target: '#database',
    aliases: 'db inventory workspace',
  },
  {
    name: 'Default storage block',
    page: 'settings',
    tab: 'items',
    target: '#purchaseBlock',
    aliases: 'location shelf bin where stock goes default block storage place',
  },
  {
    name: 'Stay signed in',
    page: 'settings',
    target: '#remember',
    aliases: 'remember me keep logged in session persist login',
  },
  {
    name: 'Test connection',
    page: 'settings',
    target: '[data-action="test-connection"]',
    aliases: 'check connection troubleshoot diagnose server credentials sign in working',
  },
  {
    name: 'Log out',
    page: 'settings',
    target: '[data-action="disconnect"]',
    aliases: 'sign out logout signout disconnect',
  },
  {
    name: 'Getting started and server certificate',
    page: 'settings',
    tab: 'help',
    target: '#panel-help',
    aliases: 'setup set up first time install certificate ssl tls https trust help guide',
  },
  {
    name: 'Help',
    page: 'help',
    target: '#title',
    aliases: 'support faq how to guide manual documentation',
  },
  {
    name: 'Added stores',
    page: 'stores',
    target: '#added-stores',
    aliases: 'shops websites sites retailers imported remove export store files',
  },
  {
    name: 'Import a store file',
    page: 'stores',
    target: '[data-action="import-store"]',
    aliases: 'add new store shop website retailer upload jsonc xpath',
  },
  {
    name: 'Export all store files',
    page: 'stores',
    target: '[data-action="export-all-stores"]',
    aliases: 'download save site configurations stores backup jsonc',
  },
  {
    name: 'Submit store files to OQM',
    page: 'stores',
    target: '[data-action="propose-all-stores"]',
    aliases: 'github pull request pr share contribute propose site configurations',
  },
  {
    name: 'Download the store template',
    page: 'stores',
    target: '#store-template',
    aliases: 'store file template example write by hand xpath selectors jsonc',
  },
  {
    name: 'Teach this store',
    page: 'stores',
    target: '#add-store',
    aliases: 'add new store shop website retailer click pick learn',
  },
  {
    name: 'Color mode',
    page: 'preferences',
    target: '#theme',
    aliases: 'dark mode light mode night mode theme appearance system',
  },
  {
    name: 'Match browser theme',
    page: 'preferences',
    target: '#match-browser-theme',
    aliases: 'firefox theme browser colors follow',
  },
  {
    name: 'Text size',
    page: 'preferences',
    target: '#text-size',
    aliases: 'font size zoom bigger larger smaller scale accessibility',
  },
  {
    name: 'Theme Colors',
    page: 'preferences',
    target: '#theme-colors',
    aliases: 'custom colours palette appearance accent',
  },
  ...colorGroups.flatMap(([, colors]) =>
    colors.map(([color, label]) => ({
      name: `Theme color: ${label}`,
      page: 'preferences',
      target: `[data-color="${color}"]`,
      aliases: 'colour custom palette appearance',
    })),
  ),
  {
    name: 'Reset colors',
    page: 'preferences',
    target: '[data-action="reset-colors"]',
    aliases: 'default colours restore theme',
  },
  {
    name: 'Keyboard Shortcuts',
    page: 'preferences',
    target: '#keyboard-shortcuts',
    aliases: 'hotkeys keys key bindings keybinds commands',
  },
  {
    name: 'Fill in new items from the product page',
    page: 'preferences',
    target: '#fill-new-items',
    aliases: 'new item defaults description keywords attributes links picture image price prefill',
  },
  {
    name: 'Delete purchase history',
    page: 'preferences',
    target: '#completed-days',
    aliases: 'completed done finished clean up auto delete remove old orders purchase inbox',
  },
  {
    name: 'Right-click search',
    page: 'preferences',
    target: '#search-menu',
    aliases: 'context menu right click search oqm lookup',
  },
  {
    name: 'Right-click search websites',
    page: 'preferences',
    target: '#search-site',
    aliases: 'context menu sites domains websites allow list',
  },
  {
    name: 'Open sidebar automatically',
    page: 'preferences',
    target: '[name="auto-open"]:checked',
    aliases: 'auto-open autoopen side panel popup open on its own',
  },
  {
    name: 'Sidebar on the left or right',
    page: 'preferences',
    target: '#sidebar-side',
    aliases: 'side panel position move other side dock',
  },
  {
    name: 'Websites for the sidebar',
    page: 'preferences',
    target: '#sidebar-sites',
    aliases: 'websites stores domains side panel auto-open list blocked block unblock filter',
  },
  {
    name: 'Export backup',
    page: 'data',
    target: '[data-action="export"]',
    aliases: 'save download back up json',
  },
  {
    name: 'Import backup',
    page: 'data',
    target: '[data-action="import-backup"]',
    aliases: 'restore load upload back up json',
  },
  {
    name: 'Export or import one part',
    page: 'data',
    target: '#backup-parts',
    aliases: 'export import settings preferences links stores history json separately category',
  },
  {
    name: 'Delete the record of stock added',
    page: 'data',
    target: '[data-action="clear-stock-record"]',
    aliases: 'clear history erase additions duplicates',
  },
  {
    name: 'Delete purchase history now',
    page: 'review',
    target: '[data-action="clear-purchase-history"]',
    aliases: 'clear history erase purchases orders completed',
  },
  {
    name: 'Clear all extension data',
    page: 'data',
    target: '[data-action="clear"]',
    aliases: 'reset erase wipe delete everything factory',
  },
  {
    name: 'Add Receipt by Hand',
    page: 'review',
    target: '[data-action="add-receipt"]',
    aliases: 'manual order purchase enter type',
  },
  {
    name: 'Import Purchase Inbox',
    page: 'review',
    target: '[data-action="import-csv"]',
    aliases: 'csv spreadsheet excel upload load',
  },
  {
    name: 'Export Purchase Inbox',
    page: 'review',
    target: '[data-action="export-csv"]',
    aliases: 'csv spreadsheet excel download save',
  },
];
/** The settings whose name, page or aliases have every word typed, as buttons that go to them. */
export function settingsResults(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    SETTINGS_INDEX.map((s, i) => ({ ...s, i }))
      .filter((s) =>
        words.every((w) =>
          `${s.name} ${PAGE_TITLES[s.page]} ${s.aliases ?? ''}`.toLowerCase().includes(w),
        ),
      )
      .map(
        (s) => /* HTML */ `
          <li>
            <button type="button" class="link" data-index="${s.i}">${esc(s.name)}</button>
            <span class="muted">· ${esc(PAGE_TITLES[s.page])}</span>
          </li>
        `,
      )
      .join('') || '<li class="muted">No settings match.</li>'
  );
}
