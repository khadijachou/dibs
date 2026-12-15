// One-off generator: build every app icon / favicon from public/dibs-logo-v3/app-icon.svg (the rounded coral tile,
// viewBox 0 0 1665 1665, #CC3316 tile background). Antialiased via sharp (SVG rendered large, then downscaled with
// lanczos). Run from app/: `node tools/gen-icons.mjs`. The art is never redrawn: app-icon.svg is the only source.
//
// Outputs (public/):
//   favicon.svg               app-icon.svg as is
//   favicon-96.png            96, transparent
//   favicon.ico               16, 32, 48
//   apple-touch-icon.png      180, full square, #CC3316 edge to edge (iOS rounds the corners)
//   icon-192.png, icon-512.png            as is (rounded tile on transparent)
//   icon-maskable-192.png, -512.png       full-bleed #CC3316, art scaled to 80 % and centred
import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import { readFile, writeFile, copyFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = join(HERE, '..', 'public', 'dibs-logo-v3', 'app-icon.svg')
const PUB = join(HERE, '..', 'public')
const CORAL_TILE = '#CC3316'

const svg = await readFile(SRC)
// Render the SVG once at a large size (transparent), then downscale from this master for crisp antialiasing.
const master = await sharp(svg, { density: 384 }).resize(1024, 1024, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()

const asIs = (size) => sharp(master).resize(size, size).png().toBuffer()

// favicon.svg: the source vector as is.
await copyFile(SRC, join(PUB, 'favicon.svg'))

// favicon-96.png and the as-is tiles on transparent.
await writeFile(join(PUB, 'favicon-96.png'), await asIs(96))
await writeFile(join(PUB, 'icon-192.png'), await asIs(192))
await writeFile(join(PUB, 'icon-512.png'), await asIs(512))

// favicon.ico: several square sizes in one file.
const icoSizes = [16, 32, 48]
const icoBufs = await Promise.all(icoSizes.map(asIs))
await writeFile(join(PUB, 'favicon.ico'), await pngToIco(icoBufs))

// apple-touch-icon.png: 180, full square, #CC3316 behind the art so the rounded iOS corners are never transparent.
await writeFile(join(PUB, 'apple-touch-icon.png'),
  await sharp(master).resize(180, 180).flatten({ background: CORAL_TILE }).png().toBuffer())

// Maskable: full-bleed #CC3316, the art scaled to 80 % and centred (Android safe zone).
async function maskable(size) {
  const inner = Math.round(size * 0.8)
  const art = await sharp(master).resize(inner, inner).png().toBuffer()
  return sharp({ create: { width: size, height: size, channels: 4, background: CORAL_TILE } })
    .composite([{ input: art, gravity: 'centre' }]).png().toBuffer()
}
await writeFile(join(PUB, 'icon-maskable-192.png'), await maskable(192))
await writeFile(join(PUB, 'icon-maskable-512.png'), await maskable(512))

console.log('Wrote favicon.svg, favicon-96.png, favicon.ico, apple-touch-icon.png, icon-192/512.png, icon-maskable-192/512.png')
