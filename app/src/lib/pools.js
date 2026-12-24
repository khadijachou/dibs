// The staking pools Dibs has checked (v1.5). Pure: no storage writes but through the small helpers below, no network,
// no React, no Date. lib/poolsApi.js fetches the live list and reads each pool's status through poolStatuses() here; the
// Add screen of a first deposit and the switch picker show the result; screens name the user's pool through pace.js
// poolName() over currentPool().
//
// Fees are NOT baked in: a fee is shown only from the live list (lib/poolsApi.js) or the last list this phone saw
// (dibs.poolsSeen). What is baked is the fixed order, the name to show when the service is down, and the payout hours.

// Section A, in this fixed order. Garuda Pool is the default: a user who never taps "Change" stakes exactly as before.
// Each address was copied from Nimiq's validators service and checked character by character against the pool's own file
// in github.com/nimiq/validators-api (public/validators/main-albatross/<address>.json). NimiqCafe pays "Every 1 minute":
// that schedule carries no whole-hour number, so its baked hours is null (the picker then shows the fee with no payout
// line). Nimiq Marketing Pool pays on the hourly cron "0 * * * *" (parsed as every 1 hour) and has a 0% fee: wherever a
// fee is shown, a live fee of exactly 0 reads "0% fee today, it may change" (feePhrase / pool_fee_zero), since a fee can
// change at any time. parseHours falls back to each baked hours only when the live schedule carries no number either.
export const CHECKED = [
  { address: 'NQ15 HNAH YRVH DFVM YHAG BSXG 0QHK KA0Q XDR7', name: 'Garuda Pool', hours: 12 },
  { address: 'NQ53 M1NT S3JD TAGM CBTK 01PX YD3U B1DE GYHB', name: 'Mint Pool', hours: 3 },
  { address: 'NQ38 VK34 DRBL S3CN M9KM 8UJN 9JY2 2KFN VQQH', name: 'Siam Pool', hours: 3 },
  { address: 'NQ44 V95C ABVY RARR SBMC V8VE M6UH EJP0 RXYQ', name: 'nim.re Staking Pool', hours: 12 },
  { address: 'NQ08 LMAK 00XK YYN9 CDXV ADVG CL0U HUBM J670', name: 'Ritvars Staking', hours: 12 },
  { address: 'NQ83 4MVH 53Q4 AL3B Q097 55GJ LUQ3 GSF0 85B7', name: 'NimiqCafe Staking', hours: null },
  { address: 'NQ08 RS08 LTKL 62QL B954 S9YP 0G3R XVKM RU2Y', name: 'Nimiq Marketing Pool', hours: 1 },
]
export const DEFAULT_POOL = CHECKED[0].address // Garuda

const norm = (a) => String(a == null ? '' : a).replace(/\s+/g, '').toUpperCase()
export const sameAddress = (a, b) => { const x = norm(a); return x !== '' && x === norm(b) }
export const isChecked = (address) => CHECKED.some((p) => sameAddress(p.address, address))
export const checkedPool = (address) => CHECKED.find((p) => sameAddress(p.address, address)) || null

// A syntactically valid Nimiq user-friendly address: NQ + 2 check digits + 32 base32 characters, 36 in all once spaces
// are removed. Rejects the demo validator placeholder ('NQ00 DEMO VALIDATOR'), so it is never stored as a known pool.
const ADDRESS_RE = /^NQ[0-9A-Z]{34}$/
export const validAddress = (a) => ADDRESS_RE.test(norm(a))

// A logo is drawn only when it is a base64 data URL of an allowed image type, under 400,000 characters. Anything else
// (a URL, an SVG that is not base64, something too big) gives null, and the picker falls back to a plain initial tile.
// The cap only decides whether we draw the logo (the full list arrives either way); a PNG data URL in a 42 px <img> is
// safe, so the limit is generous enough for the larger pool logos (e.g. Nimiq Marketing Pool's ~295,000-char PNG).
const LOGO_RE = /^data:image\/(svg\+xml|png|webp|jpeg);base64,/
export const validLogo = (logo) => typeof logo === 'string' && logo.length < 400000 && LOGO_RE.test(logo)

// "Every 3 hours" -> 3; an hourly cron "0 * * * *" (a fixed minute, every hour) -> 1; null when the schedule carries no
// number of hours (e.g. "Every 1 minute").
const parseHours = (schedule) => {
  const s = String(schedule || '')
  const m = /(\d+)\s*hours?/i.exec(s)
  if (m) return Number(m[1])
  if (/^\s*\d+\s+\*\s+\*\s+\*\s+\*\s*$/.test(s)) return 1
  return null
}
// A fee is kept only when it is a finite number in the sane 0 to 0.5 range; anything else is "fee unknown" (null).
const saneFee = (f) => (typeof f === 'number' && Number.isFinite(f) && f >= 0 && f <= 0.5 ? f : null)

// offReason(entry): why the service says a validator is not earning, or null when it is fine. Reads the fields the
// service exposes today (isListed, payoutType) and, defensively, the state fields it may add later (active / jailed /
// retired, or a status/state string), so a pool that goes inactive, jailed or retired is caught without a code change.
// score.dataStatus is NOT read here: a 'stale' score only means the fee and score numbers are a little old, not that
// the pool stopped earning. Gating pickability on 'current' once hid every pool when the service fell a scoring epoch
// behind, which is the bug this replaces.
function offReason(e) {
  if (e.isListed !== true) return 'unlisted'
  if (e.payoutType !== 'restake') return 'notrestake'
  if (e.active === false || e.isActive === false || e.inactive === true) return 'inactive'
  if (e.jailed === true || e.jailedFrom != null || e.jailedUntil != null) return 'inactive'
  if (e.retired === true || e.retiredFrom != null || Number(e.retiredBalance) > 0) return 'inactive'
  const s = (typeof e.status === 'string' && e.status) || (typeof e.state === 'string' && e.state) || ''
  if (/^(inactive|jailed|retired|deactivated|offline)$/i.test(s.trim())) return 'inactive'
  return null
}

// poolStatuses(liveList): the checked pools in the fixed order, each with a live status read from the service's
// array. Returns { address, name, fee, hours, logo, status, reason, pickable }:
//   status  'active'  listed, restaking and not inactive/jailed/retired: it is earning and can be picked (mint chip).
//           'off'     the service says it is unlisted, not restaking, or inactive/jailed/retired: shown, not pickable,
//                     with a one-line reason ('unlisted' | 'notrestake' | 'inactive').
//           'unknown' the service did not answer for it (the whole fetch failed, so liveList is not an array, or this
//                     pool was absent from the reply): can still be picked, with a "could not check" note.
// Never invents a pool or an address: it always returns exactly the baked pools, so the default (Garuda) is always
// present. A non-array liveList (service down) makes every pool 'unknown'.
export function poolStatuses(liveList) {
  const answered = Array.isArray(liveList)
  const byAddr = new Map()
  if (answered) for (const e of liveList) {
    if (!e || typeof e !== 'object') continue
    const baked = checkedPool(e.address || e.validatorAddress || e.account)
    if (!baked) continue // an address outside the checked list
    byAddr.set(norm(baked.address), e)
  }
  return CHECKED.map((p) => {
    const e = byAddr.get(norm(p.address))
    if (!e) return { address: p.address, name: p.name, fee: null, hours: p.hours, logo: null, status: 'unknown', reason: null, pickable: true }
    const name = (typeof e.name === 'string' ? e.name.trim().slice(0, 40) : '') || p.name
    const fee = saneFee(e.fee)
    const hours = parseHours(e.payoutSchedule) ?? p.hours
    const logo = validLogo(e.logo) ? e.logo : null
    const reason = offReason(e)
    if (reason) return { address: p.address, name, fee, hours, logo, status: 'off', reason, pickable: false }
    return { address: p.address, name, fee, hours, logo, status: 'active', reason: null, pickable: true }
  })
}

// The Savings pool-fact dot and payout line for the current pool's live status, matched to the poolDown notice: only a
// pool the service confirms 'off' greys the dot and replaces the payout hours with "not earning". A merely 'unknown'
// status (or active, or none) keeps the green dot and the payout line. A switch in progress is shown separately on the
// screen, before this. Returns { off, line } where line is 'off' (not earning) or 'normal' (the payout line).
export function poolRowDisplay(status) {
  const off = status === 'off'
  return { off, line: off ? 'off' : 'normal' }
}

// "5%", "3.33%", in the language's number format (fr "3,33 %" with a no-break space before the sign); nothing for null.
export function feeText(fee, lang = 'en') {
  if (typeof fee !== 'number' || !Number.isFinite(fee)) return ''
  const locale = lang === 'fr' ? 'fr-FR' : lang === 'es' ? 'es-ES' : 'en-US'
  const n = (fee * 100).toLocaleString(locale, { maximumFractionDigits: 2 })
  return lang === 'fr' ? `${n} %` : `${n}%`
}

// The full fee phrase shown under a pool name: "{fee} fee" (pool_fee), or the note "0% fee today, it may change"
// (pool_fee_zero) when the live fee is exactly 0, since a 0% fee can change at any time, or '' when the fee is unknown.
// t is the translator, passed in so this stays pure. Used by the switch picker, the first-deposit PoolRow and Savings.
export function feePhrase(t, lang, fee) {
  if (typeof fee !== 'number' || !Number.isFinite(fee)) return ''
  return fee === 0 ? t('pool_fee_zero') : t('pool_fee', { fee: feeText(fee, lang) })
}

// The payout-interval phrase for a number of hours, with the plural picked the app way (as for "1 goal" / "N goals"):
// hours === 1 reads the singular (baseKey + '_one', e.g. "pays every hour"), any other number fills {n} in the plural
// (baseKey, e.g. "pays every 3 hours"). vars carry extra placeholders (sw_pool_line needs {fee}), passed to both forms.
// baseKey is one of 'pool_pays' (picker meta line), 'pool_pays_hours' (Savings, no fee) or 'sw_pool_line' (Savings, fee).
export function hoursPhrase(t, baseKey, hours, vars = {}) {
  return hours === 1 ? t(`${baseKey}_one`, vars) : t(baseKey, { ...vars, n: hours })
}

// --- The stored choice and the known pool (the only impure part: localStorage, guarded). ---
const CHOICE_KEY = 'dibs.poolChoice' // the address picked before the first deposit
const POOL_KEY = 'dibs.pool' // the delegation last read from the user's staker
const store = () => { try { return window.localStorage } catch { return null } }
const read = (k) => { try { return store()?.getItem(k) } catch { return null } }
const write = (k, v) => { try { store()?.setItem(k, v) } catch { /* ignore */ } }

// The stored choice, re-validated: a checked address, or the default. The stored value is untrusted input.
export function getChoice() {
  const v = read(CHOICE_KEY)
  return isChecked(v) ? checkedPool(v).address : DEFAULT_POOL
}
// setChoice refuses anything that is not one of the checked pools.
export function setChoice(address) {
  if (!isChecked(address)) return false
  write(CHOICE_KEY, checkedPool(address).address)
  return true
}

// rememberPool: the delegation read from the user's staker. Accepts any syntactically valid Nimiq address, since a user
// may stake elsewhere outside Dibs. Called where the app already reads the staker (Goal and Savings).
export function rememberPool(address) {
  if (validAddress(address)) write(POOL_KEY, String(address).trim())
}
export const knownPool = () => read(POOL_KEY) || null

// The user's pool: the delegation read from their staker, else the choice made before a first deposit, else the default.
export const currentPool = () => knownPool() || getChoice()
