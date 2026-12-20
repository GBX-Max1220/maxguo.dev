import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import { SITE } from './src/config/site.mjs';

export default defineConfig({
  site: SITE.origin,
  base: SITE.base,
  integrations: [
    mdx(),
    sitemap({
    filter: (page) => !['/tools/pi-discovery/', '/research/building-trustworthy-ai/pi-discovery/', '/research/checkmycoach-demo/', '/research/checkmycoach-demo.html/', '/notes/', '/uses/'].includes(new URL(page).pathname.replace(SITE.base, '').replace(/\/?$/, '/')),
    customPages: [
      'https://gbx-max1220.github.io/maxguo.dev/research/china-time-use-2024/',
      'https://gbx-max1220.github.io/maxguo.dev/research/china-time-use-2024/report/',
      'https://gbx-max1220.github.io/maxguo.dev/research/china-time-use-2024/en/',
      'https://gbx-max1220.github.io/maxguo.dev/research/china-time-use-2024/en/report/',
      'https://gbx-max1220.github.io/maxguo.dev/research/offline-policy-improvement/',
      'https://gbx-max1220.github.io/maxguo.dev/non-answers/'
    ],
  }),
    tailwind({ applyBaseStyles: false }),
  ],
});
