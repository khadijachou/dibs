// One-off generator: rebuild public/og.png (the social share card) at its current size, 1200 x 630.
// public/dibs-logo-v3/logo-on-light.svg centred on cream #FFF6EC, about 60 % of the image height. Antialiased via
// sharp (SVG rendered large, then downscaled). Run from app/: `node tools/gen-og.mjs`. The logo is never redrawn.
import sharp from 'sharp'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const PUB = join(HERE, '..', 'public')
const W = 1200
const H = 630
const CREAM = '#FFF6EC'

const svg = await readFile(join(PUB, 'dibs-logo-v3', 'logo-on-light.svg'))
const [, , vbW, vbH] = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg.toString()).slice(1).map(Number)

const logoH = Math.round(H * 0.6)
const logoW = Math.round(logoH * (vbW / vbH))
const logo = await sharp(svg, { density: 384 }).resize(logoW, logoH, { fit: 'fill' }).png().toBuffer()

const og = await sharp({ create: { width: W, height: H, channels: 4, background: CREAM } })
  .composite([{ input: logo, gravity: 'centre' }])
  .png()
  .toBuffer()
await writeFile(join(PUB, 'og.png'), og)
console.log(`Wrote og.png ${W}x${H}: logo ${logoW}x${logoH} (${Math.round(logoH / H * 100)}% height) centred on ${CREAM}`)
