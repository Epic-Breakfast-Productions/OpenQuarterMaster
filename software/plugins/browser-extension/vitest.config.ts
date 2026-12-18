import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      // Store files and PRIVACY.md are imported as text, as esbuild's text loader does in
      // scripts/build.mjs.
      name: 'jsonc-as-text',
      transform(code, id) {
        if (id.endsWith('.jsonc') || id.endsWith('.md'))
          return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
});
