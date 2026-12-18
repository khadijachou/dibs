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
