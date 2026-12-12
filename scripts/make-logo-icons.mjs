// Builds every app icon from assets/logo-source.png (the rocket "S" logo).
// The source is portrait, so it's centred on a square navy gradient that matches
// its own background. Run: node scripts/make-logo-icons.mjs
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'

const SRC = 'assets/logo-source.png'
const TOP = '#0a1030', BOTTOM = '#26407a'

async function square(size, scale, out) {
  const bg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TOP}"/><stop offset="1" stop-color="${BOTTOM}"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/></svg>`)
  const h = Math.round(size * scale)
  const logo = await sharp(SRC).resize({ height: h, fit: 'inside' }).toBuffer()
  const meta = await sharp(logo).metadata()
  await sharp(bg).composite([{ input: logo, left: Math.round((size - meta.width) / 2), top: Math.round((size - meta.height) / 2) }])
    .png().toFile(out)
  console.log('wrote', out)
}

mkdirSync('public/icons', { recursive: true })
await square(192, 1, 'public/icons/icon-192.png')
await square(512, 1, 'public/icons/icon-512.png')
await square(512, 0.78, 'public/icons/icon-maskable-512.png') // inside the maskable safe zone
await square(180, 1, 'app/apple-icon.png')                    // iPhone home screen
await square(64, 1, 'app/icon.png')                           // browser tab
await square(128, 1, 'public/logo.png')                       // in-app brand mark
