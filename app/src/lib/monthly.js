// Monthly challenge (Dibs 2.0 part 7a): finish 20 real quests in one local month for +50 XP and that month's badge.
// Pure counting from records the app already keeps (dibs.daily.days for daily quests, dibs.quests.done for the quest of
// the week); no new counting storage. The only new storage is dibs.monthly { 'YYYY-MM': { at } }, the once-a-month
// reward marker. Nothing here pays NIM, nothing leaves the phone, and nothing changes how quests are picked or scored.
// No pressure: a missed month loses nothing, has no countdown, and a new month simply starts again at 0.
import { dayStart, getDailyDays, getQuestsDone } from './xp.js'

export const MONTHLY_TARGET = 20
export const MONTHLY_XP = 50 // the month badge carries this through the normal badge XP (lib/xp.js XP.badge), not a second grant

const pad = (n) => String(n).padStart(2, '0')
// Local 'YYYY-MM' of the month holding ms.
export const monthKey = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }

// Real daily quests done in the month (the sum of each day record's `quests`; the check-in never counts) plus the
// quests of the week completed in the month (dibs.quests.done entries whose `at` falls in it). Reads existing records only.
export function monthCount({ days = {}, weeklyDone = [], now = Date.now() } = {}) {
  const key = monthKey(now)
  const daily = Object.entries(days || {}).reduce(
    (sum, [day, rec]) => sum + (rec && rec.quests && monthKey(dayStart(day)) === key ? rec.quests : 0), 0,
  )
  const weekly = (weeklyDone || []).filter((q) => q && q.at && monthKey(Date.parse(q.at)) === key).length
  return daily + weekly
}

// { key, count, target, done (count >= target), rewarded (this month's marker exists) }.
export function monthState({ days = {}, weeklyDone = [], monthly = {}, now = Date.now() } = {}) {
  const key = monthKey(now)
  const count = monthCount({ days, weeklyDone, now })
  return { key, count, target: MONTHLY_TARGET, done: count >= MONTHLY_TARGET, rewarded: Boolean(monthly && monthly[key]) }
}

// dibs.monthly: the per-month reward marker, read and written with every access guarded.
export function getMonthly() {
  try { const v = JSON.parse(localStorage.getItem('dibs.monthly')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} } catch { return {} }
}
function writeMonthly(map) {
  try { localStorage.setItem('dibs.monthly', JSON.stringify(map)); return true } catch { return false }
}

// The reward step, safe to call as often as we like: when this month is done and not rewarded yet, write the marker
// (first, so the badge that follows is strictly downstream of it) and return its key, else null. The badge and its
// +50 XP are earned by the normal badge path from this marker (evaluate's `monthly`). If the write fails, nothing is
// granted, so it never fires twice and never half-fires.
export function settleMonthly(now = Date.now()) {
  const st = monthState({ days: getDailyDays(), weeklyDone: getQuestsDone(), monthly: getMonthly(), now })
  if (!st.done || st.rewarded) return null
  const map = getMonthly()
  map[st.key] = { at: new Date(now).toISOString() }
  if (!writeMonthly(map)) return null
  return st.key
}

// ---------------------------------------------------------------------------
// Month names, localised. A fixed day 15 avoids any month-edge surprise. Intl gives the long month ("December",
// "décembre", "diciembre") and a short form ("Dec", "déc.", "dic.").
const monthDate = (key) => { const [y, m] = String(key).split('-').map(Number); return new Date(y, (m || 1) - 1, 15) }
export const longMonth = (key, lang = 'en') => new Intl.DateTimeFormat(lang, { month: 'long' }).format(monthDate(key))
// Upper-case long month for the {MONTH} tag: DECEMBER / DÉCEMBRE / DICIEMBRE.
export const upperMonth = (key, lang = 'en') => longMonth(key, lang).toLocaleUpperCase(lang)
// Three-letter upper-case tag for the badge art: DEC / DÉC / DIC (Intl short, any dot stripped).
export const tagMonth = (key, lang = 'en') =>
  new Intl.DateTimeFormat(lang, { month: 'short' }).format(monthDate(key)).replace(/\.+/g, '').toLocaleUpperCase(lang)

// French "de décembre" / "d'avril": elide before a vowel (avril, août, octobre among the months). Built here and tested
// so no month ever reads "de avril". For en and es the month word is used as given (en "December", es "diciembre").
export const frDeMonth = (key) => { const m = longMonth(key, 'fr'); return `${/^[aâàäeéèêëiîïoôöuûü]/i.test(m) ? "d'" : 'de '}${m}` }
// The month word for the reward sub line, by language: fr folds the "de"/"d'" in, en and es pass the plain long month.
export const subMonth = (key, lang = 'en') => (lang === 'fr' ? frDeMonth(key) : longMonth(key, lang))

// Last calendar day of the month, as a Date, for the "Ends {date}" line.
export const lastOfMonth = (key) => { const [y, m] = String(key).split('-').map(Number); return new Date(y, m, 0) }

// The badge name for a month key ("December 2026", "décembre 2026", "diciembre 2026"), from the shared string.
export const monthBadgeName = (key, t, lang = 'en') => t('badge_month_name', { month: longMonth(key, lang), year: String(key).slice(0, 4) })
