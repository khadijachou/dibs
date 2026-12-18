// Dibs 2.0.1 (animal avatars): the set and its order, the webp + share-PNG files, the default rules, the share-image
// size against the server cap, and the new strings. Pure apart from the device store, a Map shim here (like looks.test).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
}

const {
  AVATARS, ANIMAL_KEYS, DEFAULT_AVATAR, TILES, isAvatarKey, getAvatar, setAvatar,
  storedAvatar, randomAnimal, isExistingUser, defaultAvatarFor,
} = await import('./avatars.js')
const { setName } = await import('./name.js')
const { setAvatarId } = await import('./looks.js')
const { DICTS } = await import('./i18n.js')

beforeEach(() => mem.clear())

// The 16 keys in the spec order (section 1): Nimiq Pay first, then the 15 animals.
const ORDER = ['nimiq', 'fox', 'owl', 'frog', 'penguin', 'bear', 'rabbit', 'cat', 'panda', 'raccoon', 'hedgehog', 'koala', 'otter', 'lion', 'elephant', 'hippo']
const pub = (p) => new URL(`../../public/${p}`, import.meta.url)

test('AVATARS has the 16 keys in the spec order, Nimiq Pay first', () => {
  assert.deepEqual(AVATARS.map((a) => a.key), ORDER)
  assert.equal(DEFAULT_AVATAR, 'nimiq')
  assert.deepEqual(ANIMAL_KEYS, ORDER.slice(1))
  // Every animal names a known tint; Nimiq Pay rides the track tile.
  for (const a of AVATARS) assert.ok(a.key === 'nimiq' ? a.tile === 'track' : a.tile in TILES, `${a.key} tile`)
})

test('every animal has a webp in public/avatars and a 96 px share PNG in public/avatars/share', () => {
  for (const key of ANIMAL_KEYS) {
    assert.ok(existsSync(pub(`avatars/${key}.webp`)), `${key}.webp missing`)
    assert.ok(existsSync(pub(`avatars/share/${key}.png`)), `${key}.png (share) missing`)
  }
})

test('default: an existing user keeps Nimiq Pay (a saved name or any goal)', () => {
  setName('Sam')
  assert.ok(isExistingUser('NQ_addr'))
  assert.equal(defaultAvatarFor('NQ_addr'), 'nimiq')
  mem.clear()
  localStorage.setItem('dibs.goals', JSON.stringify([{ id: 'g1' }]))
  assert.ok(isExistingUser('NQ_addr'))
  assert.equal(defaultAvatarFor('NQ_addr'), 'nimiq')
})

test('default: a brand-new user gets an animal, never Nimiq Pay', () => {
  for (let i = 0; i < 100; i++) {
    const a = defaultAvatarFor('NQ_addr') // no name, no goals
    assert.notEqual(a, 'nimiq')
    assert.ok(ANIMAL_KEYS.includes(a), a)
  }
})

test('an unknown stored key falls back to Nimiq Pay', () => {
  assert.equal(getAvatar(), 'nimiq') // nothing stored
  assert.equal(storedAvatar(), null)
  setAvatarId('dragon')
  assert.equal(isAvatarKey('dragon'), false)
  assert.equal(getAvatar(), 'nimiq')
  assert.equal(storedAvatar(), null)
  setAvatar('fox')
  assert.equal(getAvatar(), 'fox')
})

test('Surprise me never returns the current key or Nimiq Pay', () => {
  for (const current of ANIMAL_KEYS) {
    for (let i = 0; i < 40; i++) {
      const next = randomAnimal(current)
      assert.notEqual(next, current)
      assert.notEqual(next, 'nimiq')
      assert.ok(ANIMAL_KEYS.includes(next), next)
    }
  }
})

// The server's avatar cap (friends/src/rules.js validAvatar): a data URL of at most this many characters.
const AVATAR_LIMIT = Number(/s\.length\s*>\s*(\d+)/.exec(readFileSync(new URL('../../../friends/src/rules.js', import.meta.url), 'utf8'))[1])

test('the share cap is read from the server rule', () => {
  assert.equal(AVATAR_LIMIT, 12288)
})

test('every share PNG as a data URL is well under the server avatar limit', () => {
  for (const key of ANIMAL_KEYS) {
    const buf = readFileSync(pub(`avatars/share/${key}.png`))
    const dataUrl = `data:image/png;base64,${buf.toString('base64')}`
    assert.ok(dataUrl.startsWith('data:image/png;base64,'), key)
    assert.ok(dataUrl.length < AVATAR_LIMIT, `${key}: ${dataUrl.length} chars, limit ${AVATAR_LIMIT}`)
  }
})

// Every new string key, in all three languages.
const STRING_KEYS = [
  'look_pick', 'look_avatar', 'look_avatar_title', 'look_surprise', 'look_avatar_note', 'look_avatar_soon',
  ...ORDER.map((k) => `avatar_${k}`), ...ORDER.map((k) => `avatar_${k}_story`),
]

test('all new strings exist in en, fr and es, with no em dash and no "!"', () => {
  for (const lang of ['en', 'fr', 'es']) {
    const dict = DICTS[lang]
    for (const key of STRING_KEYS) {
      const v = dict[key]
      assert.equal(typeof v, 'string', `${lang}.${key} missing`)
      assert.ok(v.trim().length > 0, `${lang}.${key} empty`)
      assert.ok(!v.includes('—'), `${lang}.${key} has an em dash`)
      assert.ok(!v.includes('!'), `${lang}.${key} has a "!"`)
    }
  }
})

test('every en story is at most 110 characters', () => {
  for (const k of ORDER) {
    const story = DICTS.en[`avatar_${k}_story`]
    assert.ok(story.length <= 110, `${k}: ${story.length} chars`)
  }
})
