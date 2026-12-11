// v1.11.1 part 2 "Occasions": an occasion presets a goal's date and adds a small local label. Display only.
// It never picks the card, never changes the amount, and the goal object never changes shape: createGoal is called
// with exactly the same arguments as a pill-made goal with the same days. The tag lives in its own storage key
// (dibs.goalTags), keyed by goal id, like the gift tag in lib/gifts.js. Pure: no React, no SDK, nothing on chain.
import { localDate } from './startBy.js'

export const OCCASIONS = ['gift', 'birthday', 'holidays']

const DAY = 864e5

// Whole local days from today's local midnight to the date's local midnight, both snapped to local midnight. Math.round
// absorbs the 23 h / 25 h a DST change puts between two midnights, so the count is never half a day off (same style as
// lib/startBy.js; localDate is reused so a bare 'YYYY-MM-DD' is read as a local day, never the UTC day).
export function daysUntil(date, now = Date.now()) {
  return Math.round((localDate(date) - localDate(now)) / DAY)
}

// A local 'YYYY-MM-DD'. Reused by the birthday picker so the native calendar opens on tomorrow, not today.
const p2 = (n) => String(n).padStart(2, '0')
const toYmd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`

// Tomorrow as a local 'YYYY-MM-DD' (the device zone's day after today's local midnight).
export function tomorrowYmd(now = Date.now()) {
  const t = localDate(now)
  return toYmd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1))
}

// True only for a real 'YYYY-MM-DD' calendar day from tomorrow to one year ahead, read as a local day (like daysUntil,
// so it never slips a day near local midnight in any zone). Rejects the empty string, garbage, today, the past, and a
// date more than 365 whole local days away. A string that passes the shape check but is not a real day ('2026-13-40',
// which rolls over) fails the round-trip and is rejected. This is the gate: a date iOS fills in or a value that ignores
// min/max is only kept when this returns true, so a birthday goal never gets days < 1.
export function birthdayDateOk(ymd, now = Date.now()) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false
  if (toYmd(localDate(ymd)) !== ymd) return false // rolled over: not a real calendar day
  const days = daysUntil(ymd, now)
  return days >= 1 && days <= 365
}

// The holidays date to aim for, this December only. 24 December while it is still at least 7 whole local days away
// (so up to and including 17 Dec), then 31 December from 18 Dec, then null from 25 December (the tile hides). Also null
// from 1 January to 31 October: the tile is for the November-December season. Returns a local Date at midnight, or null.
export function holidaysDate(now = Date.now()) {
  const today = localDate(now)
  if (today.getMonth() < 10) return null // January through October: off-season (November = 10, December = 11)
  const year = today.getFullYear()
  const dec24 = new Date(year, 11, 24)
  if (daysUntil(dec24, now) >= 7) return dec24 // up to 17 Dec
  if (daysUntil(dec24, now) >= 0) return new Date(year, 11, 31) // 18 Dec through 24 Dec
  return null // 25 December onward
}

// Occasion tags, in localStorage dibs.goalTags = { [goalId]: 'gift' | 'birthday' | 'holidays' }. The JSON parse is
// guarded like every other dibs.* key, so a corrupt value never throws.
const KEY = 'dibs.goalTags'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const write = (m) => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* private mode */ } }

export const getTag = (id) => (id ? read()[id] || null : null)
export function setTag(id, occ) {
  if (!id || !OCCASIONS.includes(occ)) return
  const m = read()
  m[id] = occ
  write(m)
}
export function removeTag(id) {
  const m = read()
  if (id in m) { delete m[id]; write(m) }
}

// The Plan `days` for an occasion, so the deadline, weeks and weekly come out exactly as they would for a pill goal
// with that many days (createGoal is then called with the same arguments). holidays: whole days to the holidays date
// (or the pill value off-season, when the date is gone). birthday: whole days to the picked date, or null until one is
// picked (Create stays disabled). gift or none: the pill value unchanged.
export function occasionDays(occasion, { picked = null, pillDays = null, now = Date.now() } = {}) {
  if (occasion === 'holidays') { const h = holidaysDate(now); return h ? daysUntil(h, now) : pillDays }
  if (occasion === 'birthday') return picked ? daysUntil(picked, now) : null
  return pillDays
}

// The string key for an occasion's pill label (Home card and Goal hero): gift -> occ_tag_gift, birthday -> occ_bday,
// holidays -> occ_hol. null for anything else.
export const tagLabelKey = (occ) => (occ === 'gift' ? 'occ_tag_gift' : occ === 'birthday' ? 'occ_bday' : occ === 'holidays' ? 'occ_hol' : null)
