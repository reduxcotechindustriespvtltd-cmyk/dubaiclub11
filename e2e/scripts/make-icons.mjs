import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = '/Users/apple/Desktop/projects/gamezone/apps/web/public/icons';
mkdirSync(OUT, { recursive: true });

/**
 * The app icon: the coin mark used across the product, on the brand gradient.
 * `pad` is the share of the canvas kept clear of content — Android maskable icons crop
 * to a circle, so their artwork has to sit inside the middle 80%.
 */
const page = (size, pad, rounded) => `
<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;
            background:linear-gradient(135deg,#8b5cf6 0%,#6d4bf6 45%,#16c784 100%);
            border-radius:${rounded ? size * 0.22 : 0}px">
  <svg width="${size * (1 - pad * 2)}" height="${size * (1 - pad * 2)}" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="26" fill="rgba(0,0,0,0.28)"/>
    <circle cx="32" cy="32" r="21" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="99 33" transform="rotate(-45 32 32)"/>
    <text x="32" y="41" text-anchor="middle" font-size="26" font-weight="800"
          font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" fill="#fff">G</text>
  </svg>
</div></body></html>`;

const browser = await chromium.launch();

for (const [file, size, pad, rounded] of [
  ['icon-192.png', 192, 0.18, true],
  ['icon-512.png', 512, 0.18, true],
  ['maskable-512.png', 512, 0.26, false],
  ['apple-touch-icon.png', 180, 0.18, false],
  ['favicon-32.png', 32, 0.12, false],
]) {
  const tab = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await tab.setContent(page(size, pad, rounded));
  await tab.screenshot({ path: `${OUT}/${file}`, omitBackground: true });
  await tab.close();
  console.log('wrote', file, `${size}x${size}`);
}

await browser.close();
