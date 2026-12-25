// Dibs 2.0.1 (animal avatars): the avatar set and the local choice. Display only: nothing here pays NIM, grants XP or
// talks to the Friends server. The chosen avatar is stored with the other look settings (lib/looks.js, dibs.look.avatar)
// and drawn by components/Avatar.jsx (AnimalAvatar). An animal is a webp in public/avatars/<key>.webp; 'nimiq' is the
// wallet identicon that Avatar.jsx already draws, unchanged. See ~/dibs/specs/dibs-avatars-v2-spec-2026-12-18.md.
import { getAvatarId, setAvatarId } from './looks.js'
import { getName } from './name.js'
import { listGoals } from './goals.js'

// The tile behind each avatar: a swatch coloured for contrast, never the animal's own main colour. Light and dark use
// the same animal tints (they hold up on the dark ground); only Nimiq Pay's track tile differs by theme, handled in CSS
// (the tile-track class reads var(--chunk-track), #EFE6DA light / #2f2c38 dark).
export const TILES = { mint: '#DDF2EA', coral: '#FFE3D8', butter: '#FFF1CC' }

// Nimiq Pay first, then the 15 animals in the spec order. Each animal names its tile tint (a key of TILES).
export const AVATARS = [
  { key: 'nimiq', tile: 'track' },
  { key: 'fox', tile: 'mint' },
  { key: 'owl', tile: 'mint' },
  { key: 'frog', tile: 'coral' },
  { key: 'penguin', tile: 'butter' },
  { key: 'bear', tile: 'mint' },
  { key: 'rabbit', tile: 'mint' },
  { key: 'cat', tile: 'butter' },
  { key: 'panda', tile: 'coral' },
  { key: 'raccoon', tile: 'butter' },
  { key: 'hedgehog', tile: 'mint' },
  { key: 'koala', tile: 'coral' },
  { key: 'otter', tile: 'mint' },
  { key: 'lion', tile: 'mint' },
  { key: 'elephant', tile: 'butter' },
  { key: 'hippo', tile: 'mint' },
]

export const DEFAULT_AVATAR = 'nimiq'
export const ANIMAL_KEYS = AVATARS.filter((a) => a.key !== DEFAULT_AVATAR).map((a) => a.key)
const BY_KEY = Object.fromEntries(AVATARS.map((a) => [a.key, a]))

// Holiday hat placement (2.1.12), per animal, in % of the square animal image. w = the hat width; y = where the hat's
// brim anchor (the point 47% across and 86% down the hat PNG, which is 600 x 385) sits, with x fixed at 50%. The animal
// image is drawn at 84% and bottom-anchored (CSS .av-hatbox) so the hat has room above it and stays inside the tile.
// From the spec table (dibs-holiday-touch-spec-2026-12-25.md section 1); never redrawn, the hat is public/holiday/hat.png.
export const HAT_PLACE = {
  fox: { w: 47.8, y: 27.4 }, owl: { w: 47.8, y: 25.2 }, frog: { w: 35.1, y: 36.0 },
  penguin: { w: 43.1, y: 28.4 }, bear: { w: 47.8, y: 29.3 }, rabbit: { w: 39.9, y: 31.3 },
  cat: { w: 47.8, y: 30.3 }, panda: { w: 47.8, y: 31.6 }, raccoon: { w: 47.8, y: 32.2 },
  hedgehog: { w: 44.7, y: 29.0 }, koala: { w: 47.8, y: 26.5 }, otter: { w: 41.5, y: 30.6 },
  lion: { w: 49.4, y: 20.1 }, elephant: { w: 47.8, y: 27.1 }, hippo: { w: 43.1, y: 30.6 },
}
const HAT_RATIO = 385 / 600 // the hat PNG is 600 wide x 385 tall

// The inline style for the hat <img>, positioned inside the 84% animal-image box (so every % is of that box): the hat is
// w% wide; its anchor (0.47w across, 0.86 * ratio * w down) is pinned to (50%, y%). null for a key with no placement.
export function hatStyle(key) {
  const p = HAT_PLACE[key]
  if (!p) return null
  const left = 50 - 0.47 * p.w
  const top = p.y - 0.86 * HAT_RATIO * p.w
  return { width: `${p.w}%`, left: `${left.toFixed(3)}%`, top: `${top.toFixed(3)}%` }
}
// An animal that can wear the hat (every animal has a placement; 'nimiq' never does).
export const canWearHat = (key) => Object.prototype.hasOwnProperty.call(HAT_PLACE, key)

// A known avatar key ('nimiq' or one of the 15 animals).
export const isAvatarKey = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(BY_KEY, k)
// The entry for a key, falling back to Nimiq Pay for an unknown one (so a swatch always has a tile).
export const avatarEntry = (k) => BY_KEY[isAvatarKey(k) ? k : DEFAULT_AVATAR]
// The webp path for an animal key (never called for 'nimiq', which is the wallet identicon).
export const animalSrc = (k) => `/avatars/${k}.webp`

// The choice actually saved on this phone (a known key), or null when none has ever been picked.
export function storedAvatar() {
  const id = getAvatarId()
  return isAvatarKey(id) ? id : null
}
// The stored choice, an unknown or missing key falling back to Nimiq Pay, so bad data and existing users are safe.
export function getAvatar() {
  return storedAvatar() || DEFAULT_AVATAR
}
// Save a choice (a known key only; anything else is ignored). Goes through the look-settings helpers, so the look
// event fires and every open avatar re-renders.
export function setAvatar(key) {
  if (isAvatarKey(key)) setAvatarId(key)
}

// A random animal, never Nimiq Pay and never `exclude` (Surprise me passes the current key; the new-user default passes
// nothing). Falls back to the whole animal set if `exclude` would empty it.
export function randomAnimal(exclude = null) {
  const pool = ANIMAL_KEYS.filter((k) => k !== exclude)
  const list = pool.length ? pool : ANIMAL_KEYS
  return list[Math.floor(Math.random() * list.length)]
}

// An existing user: a name or any goal already saved on this phone. Used so an upgrade never changes a face without
// asking (existing user -> Nimiq Pay). `address` is only used to look up the ledger; pass the app address.
export function isExistingUser(address) {
  try { return Boolean(getName()) || listGoals(address).length > 0 } catch { return Boolean(getName()) }
}
// The avatar for a phone that has never chosen one: Nimiq Pay for an existing user, a random animal for a brand-new
// one. The name step shows this pre-selected and saves it when the name is confirmed.
export function defaultAvatarFor(address) {
  return isExistingUser(address) ? DEFAULT_AVATAR : randomAnimal()
}
