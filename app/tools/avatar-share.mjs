// One-off generator (Dibs 2.0.1 animal avatars): render each animal webp on its round tint tile at 96 x 96 and write a
// 64-colour palette PNG to public/avatars/share/<key>.png. These are what a friend receives when the user shares their
// avatar (lib/friends.js gatherAvatar fetches one and turns it into a data URL at runtime, no canvas encoding). The art
// is never redrawn: the webp is composited as delivered. Run from app/: `node tools/avatar-share.mjs`.
// The tile tints and the key -> tile mapping mirror lib/avatars.js (duplicated here so the tool needs no browser deps).
import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const AVATARS_DIR = join(HERE, '..', 'public', 'avatars')
const OUT_DIR = join(AVATARS_DIR, 'share')

const SIZE = 96
const INNER = Math.round(SIZE * 0.86) // the animal fills about 86 % of the tile, like AnimalAvatar
const TILES = { mint: '#DDF2EA', coral: '#FFE3D8', butter: '#FFF1CC' }
// Nimiq Pay is not here: its share image stays the wallet identicon, generated on the phone.
const AVATARS = [
  { key: 'fox', tile: 'mint' }, { key: 'owl', tile: 'mint' }, { key: 'frog', tile: 'coral' },
  { key: 'penguin', tile: 'butter' }, { key: 'bear', tile: 'mint' }, { key: 'rabbit', tile: 'mint' },
  { key: 'cat', tile: 'butter' }, { key: 'panda', tile: 'coral' }, { key: 'raccoon', tile: 'butter' },
  { key: 'hedgehog', tile: 'mint' }, { key: 'koala', tile: 'coral' }, { key: 'otter', tile: 'mint' },
  { key: 'lion', tile: 'mint' }, { key: 'elephant', tile: 'butter' }, { key: 'hippo', tile: 'mint' },
]

await mkdir(OUT_DIR, { recursive: true })
for (const { key, tile } of AVATARS) {
  const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2}" fill="${TILES[tile]}"/></svg>`)
  const base = await sharp(circle).png().toBuffer()
  const animal = await sharp(join(AVATARS_DIR, `${key}.webp`))
    .resize(INNER, INNER, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer()
  const out = await sharp(base)
    .composite([{ input: animal, gravity: 'centre' }])
    .png({ palette: true, colours: 64 })
    .toBuffer()
  await writeFile(join(OUT_DIR, `${key}.png`), out)
  console.log(`avatars/share/${key}.png  ${out.length} bytes  (${tile} tile)`)
}
console.log(`Wrote ${AVATARS.length} share PNGs to ${OUT_DIR}`)

// Holiday variants (Dibs 2.1.12): <key>-hat.png. The animal drops to 84 % and bottom-anchors so the hat has room above
// it, then the hat PNG (public/holiday/hat.png, 600 x 385, never redrawn) is composited by the per-animal placement.
// This is the SAME geometry as the on-screen hat (components/Avatar.jsx + lib/avatars.js hatStyle), so a friend sees the
// exact picture the user sees. lib/friends.js fetches <key>-hat.png while the holiday hat is on; plain again after 6 Jan.
// HAT_PLACE mirrors lib/avatars.js (duplicated so the tool needs no browser deps). Skipped with a note if hat.png is
// not in the repo yet. Re-run this tool (`node tools/avatar-share.mjs`) after adding hat.png, and commit the variants.
const HAT_SRC = join(HERE, '..', 'public', 'holiday', 'hat.png')
const HAT_RATIO = 385 / 600
const HAT_PLACE = {
  fox: { w: 47.8, y: 27.4 }, owl: { w: 47.8, y: 25.2 }, frog: { w: 35.1, y: 36.0 },
  penguin: { w: 43.1, y: 28.4 }, bear: { w: 47.8, y: 29.3 }, rabbit: { w: 39.9, y: 31.3 },
  cat: { w: 47.8, y: 30.3 }, panda: { w: 47.8, y: 31.6 }, raccoon: { w: 47.8, y: 32.2 },
  hedgehog: { w: 44.7, y: 29.0 }, koala: { w: 47.8, y: 26.5 }, otter: { w: 41.5, y: 30.6 },
  lion: { w: 49.4, y: 20.1 }, elephant: { w: 47.8, y: 27.1 }, hippo: { w: 43.1, y: 30.6 },
}
const { existsSync } = await import('node:fs')
if (!existsSync(HAT_SRC)) {
  console.log('\nholiday/hat.png not found: skipped the -hat variants. Add the hat, then re-run to write them.')
} else {
  const INNER84 = Math.round(SIZE * 0.84)
  const boxLeft = Math.round((SIZE - INNER84) / 2)
  const boxTop = SIZE - INNER84
  for (const { key, tile } of AVATARS) {
    const p = HAT_PLACE[key]
    const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2}" fill="${TILES[tile]}"/></svg>`)
    const base = await sharp(circle).png().toBuffer()
    const animal = await sharp(join(AVATARS_DIR, `${key}.webp`))
      .resize(INNER84, INNER84, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toBuffer()
    const hatW = Math.max(1, Math.round((p.w / 100) * INNER84))
    const hat = await sharp(HAT_SRC).resize({ width: hatW }).toBuffer()
    const hatLeft = Math.round(boxLeft + ((50 - 0.47 * p.w) / 100) * INNER84)
    const hatTop = Math.round(boxTop + ((p.y - 0.86 * HAT_RATIO * p.w) / 100) * INNER84)
    const out = await sharp(base)
      .composite([
        { input: animal, top: boxTop, left: boxLeft },
        { input: hat, top: hatTop, left: hatLeft },
      ])
      .png({ palette: true, colours: 64 })
      .toBuffer()
    await writeFile(join(OUT_DIR, `${key}-hat.png`), out)
    console.log(`avatars/share/${key}-hat.png  ${out.length} bytes`)
  }
  console.log(`Wrote ${AVATARS.length} hat variants to ${OUT_DIR}`)
}
