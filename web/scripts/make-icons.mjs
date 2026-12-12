// Generates PWA PNG icons from public/favicon.svg using ImageMagick (`convert`).
// Corners are flattened onto the brand color so iOS/maskable icons have no transparency.
// Run once: `npm run icons`. The PNGs are committed, so the build doesn't need ImageMagick.
import { execFileSync } from 'node:child_process'
const svg = new URL('../public/favicon.svg', import.meta.url).pathname
const out = (n) => new URL(`../public/${n}`, import.meta.url).pathname
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  execFileSync('convert', ['-background', '#10b981', '-density', '1200', svg, '-resize', `${size}x${size}`, '-flatten', '-depth', '8', out(name)])
  console.log('wrote', name)
}
