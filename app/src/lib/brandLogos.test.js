// v1.1.7: Steam, Best Buy, Apple, Uber and Fortnite draw their official logo files, contained on the white plate (no
// logoPlate 'fill', no simple-icons glyph, no dark tile). Flightgift keeps its square icon filling the tile (the wide
// wordmark was unreadable at chip size). Uber Eats keeps its simple-icons glyph.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { BRANDS } from './brands.js'
import { BRAND_ICONS, DARK_TILES } from './brandIcons.js'

const FILES = {
  steam: '/logos/steam.png',
  bestbuy: '/logos/Best-Buy.png',
  apple: '/logos/apple.png',
  uber: '/logos/uber.png',
  fortnite: '/logos/fortnite.png',
}
const pub = (p) => new URL(`../../public${p}`, import.meta.url)

test('the five brands point to their logo file, which exists in app/public/logos, with no logoPlate fill', () => {
  for (const [key, file] of Object.entries(FILES)) {
    const b = BRANDS.find((x) => x.key === key)
    assert.ok(b, key)
    assert.equal(b.logo, file, key)
    assert.ok(existsSync(pub(file)), `${file} exists`)
    assert.notEqual(b.logoPlate, 'fill', `${key} has no logoPlate fill`)
  }
})

test('Flightgift keeps its square icon, filling the tile', () => {
  const b = BRANDS.find((x) => x.key === 'flightgift')
  assert.equal(b.logo, '/logos/flightgift.jpg')
  assert.equal(b.logoPlate, 'fill')
  assert.ok(existsSync(pub(b.logo)))
  assert.equal(BRAND_ICONS.flightgift, undefined)
})

test('the six brands have no simple-icons glyph and no dark tile, so BrandLogo draws the file; Uber Eats keeps its glyph', () => {
  for (const key of [...Object.keys(FILES), 'flightgift']) {
    assert.equal(BRAND_ICONS[key], undefined, key)
    assert.equal(DARK_TILES[key], undefined, key)
  }
  assert.ok(BRAND_ICONS.ubereats)
})

// v1.8.1 AI & Tools logos: five coloured marks on the default white plate, and NordPass (a white mountain on its own
// teal square) on a teal plate the picture blends into. Surfshark keeps its simple-icons glyph (no logo file). Every
// tile stays as the fallback; the letter is unchanged.
const AI_TOOLS = {
  chatgpt: { file: '/logos/chatgpt.png', letter: 'C' },
  ppq: { file: '/logos/ppq.png', letter: 'P' },
  nordpass: { file: '/logos/nordpass.png', letter: 'N', plate: '#00cfb6' },
  exitlag: { file: '/logos/exitlag.png', letter: 'E' },
  gworkspace: { file: '/logos/gworkspace.png', letter: 'G' },
  msoffice: { file: '/logos/msoffice.png', letter: 'M' },
}

test('the AI & Tools logos point to their file, keep their letter tile, and only NordPass gets a coloured plate', () => {
  for (const [key, spec] of Object.entries(AI_TOOLS)) {
    const b = BRANDS.find((x) => x.key === key)
    assert.ok(b, key)
    assert.equal(b.logo, spec.file, key)
    assert.ok(existsSync(pub(spec.file)), `${spec.file} exists`)
    assert.equal(b.logoPlate, spec.plate, `${key} plate`) // undefined = default white plate, except NordPass teal
    assert.notEqual(b.logoPlate, 'fill', `${key} is not a fill plate`)
    assert.equal(b.tile.letter, spec.letter, `${key} tile letter unchanged`)
    assert.equal(BRAND_ICONS[key], undefined, `${key} has no simple-icons glyph`)
  }
})

test('Surfshark keeps its simple-icons glyph and no logo file', () => {
  const b = BRANDS.find((x) => x.key === 'surfshark')
  assert.equal(b.logo, null)
  assert.ok(BRAND_ICONS.surfshark)
})

// v1.8.5: six new-brand logo files. Minecraft, Domino's, Pizza Hut and Walmart are coloured marks on the default white
// plate; Hulu and FlixBus are marks on their own coloured tile, so they get a plate in that colour the picture blends
// into. Each keeps its letter tile as the fallback and has no simple-icons glyph. istore and mlbb are not approved yet.
const NEW15_LOGOS = {
  minecraft: { file: '/logos/minecraft.png', letter: 'M', plate: undefined },
  dominos: { file: '/logos/dominos.png', letter: 'D', plate: undefined },
  pizzahut: { file: '/logos/pizzahut.png', letter: 'P', plate: undefined },
  walmart: { file: '/logos/walmart.png', letter: 'W', plate: undefined },
  hulu: { file: '/logos/hulu.png', letter: 'H', plate: '#1CE783' },
  flixbus: { file: '/logos/flixbus.png', letter: 'F', plate: '#73D700' },
}

test('the six v1.8.5 logos point to their file, keep their letter tile, a plate only for Hulu and FlixBus, no glyph', () => {
  for (const [key, spec] of Object.entries(NEW15_LOGOS)) {
    const b = BRANDS.find((x) => x.key === key)
    assert.ok(b, key)
    assert.equal(b.logo, spec.file, key)
    assert.ok(existsSync(pub(spec.file)), `${spec.file} exists`)
    assert.equal(b.logoPlate, spec.plate, `${key} plate`) // undefined = default white plate, except Hulu and FlixBus
    assert.notEqual(b.logoPlate, 'fill', `${key} is not a fill plate`)
    assert.equal(b.tile.letter, spec.letter, `${key} tile letter kept as fallback`)
    assert.equal(BRAND_ICONS[key], undefined, `${key} has no simple-icons glyph`)
  }
})

// v1.8.6: Mobile Legends got its logo file (an orange mark on transparency, so the default white plate). It keeps its
// letter tile as the fallback and has no simple-icons glyph.
test('Mobile Legends points to its logo file on the white plate, keeps its letter tile, no glyph', () => {
  const b = BRANDS.find((x) => x.key === 'mlbb')
  assert.equal(b.logo, '/logos/mlbb.png')
  assert.ok(existsSync(pub('/logos/mlbb.png')), '/logos/mlbb.png exists')
  assert.equal(b.logoPlate, undefined, 'default white plate')
  assert.notEqual(b.logoPlate, 'fill')
  assert.equal(b.tile.letter, 'M', 'letter tile kept as fallback')
  assert.equal(BRAND_ICONS.mlbb, undefined, 'no simple-icons glyph')
})

// v1.8.7: iStore got its logo file, its own black square, so logoPlate 'fill' (the picture fills the tile) and the card
// and tile go black to match. It keeps its letter tile as the fallback and has no simple-icons glyph.
test('iStore points to its logo file, fills the tile, card and tile are black, letter tile kept, no glyph', () => {
  const b = BRANDS.find((x) => x.key === 'istore')
  assert.equal(b.logo, '/logos/istore.jpg')
  assert.ok(existsSync(pub('/logos/istore.jpg')), '/logos/istore.jpg exists')
  assert.equal(b.logoPlate, 'fill', 'the black square fills the tile')
  assert.deepEqual(b.color, ['#3a3744', '#000000'], 'card gradient ends in black')
  assert.equal(b.tile.bg, '#000000', 'tile background black to match the logo')
  assert.equal(b.tile.letter, 'i', 'letter tile kept as fallback')
  assert.equal(BRAND_ICONS.istore, undefined, 'istore has no simple-icons glyph')
})
