// @ts-check
import { appendFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // A link to an earlier version must not download a different edition under the old name.
  integrations: [{
    name: 'retired-downloads',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        await appendFile(new URL('_redirects', dir),
          '\n/library/26120901/Finance_Atlas_v0.19.0.zip  /library/26120901/#work-model-original  302\n');
      },
    },
  }],
  // Preserve literal punctuation in specification text and copyable shell commands.
  markdown: { processor: satteri({ features: { smartPunctuation: false } }) },
  vite: {
    plugins: [tailwindcss()],
    server: {
      watch: {
        ignored: [
          "**/public/vendor/**",
          "**/public/viewer/**",
          "**/public/3dss/**",
          "**/public/library/**",
        ],
      },
    },
  },
});