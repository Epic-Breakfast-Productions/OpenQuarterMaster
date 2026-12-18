/** Store files (src/stores/*.jsonc) are bundled as text and read by parseStoreFile. */
declare module '*.jsonc' {
  const text: string;
  export default text;
}
/** PRIVACY.md is bundled as text and shown on the full page's Privacy page. */
declare module '*.md' {
  const text: string;
  export default text;
}
