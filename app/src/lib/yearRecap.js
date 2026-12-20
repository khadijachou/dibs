// "Your year with Dibs" (v1.11.1 part 4a): the data behind the once-a-year recap. Pure and display only. It never
// talks to the chain or the shop, nothing new leaves the phone: no rank or comparison with others, no fiat, no address,
// no code, no XP. `now` is always passed in (no Date.now here), so every window runs the same under node --test with a
// fixed clock and a chosen TZ. The only storage is which year's recap has already been seen (getYearSeen/setYearSeen).
import { savedNim, isSavingGoal } from './goals.js'
import { longestRunWeeks } from './insights.js'

// The recap window: open from 26 December to 15 January, in the phone's local time. `year` is the year the recap is
// about: the current year in December (the year that just ran), the previous year in January.
export function recapWindow(now) {
  const d = new Date(now)
  const m = d.getMonth() // 0 = Jan, 11 = Dec
  const day = d.getDate()
  const fullYear = d.getFullYear()
  const on = (m === 11 && day >= 26) || (m === 0 && day <= 15)
  const year = m === 0 ? fullYear - 1 : fullYear
  return { on, year }
}

// A counted deposit: NIM sent from the wallet, same rule as insights.js (nim > 0 and NO kind). Moves, withdrawals and
// kept-in-wallet entries are negative or tagged, so they never count.
const countedDeposits = (g) => (g?.deposits || []).filter((d) => !d.kind && d.nim > 0)

// Is this ISO date in the given calendar year, in local time?
function inYear(iso, year) {
  const t = Date.parse(iso)
  return Number.isFinite(t) && new Date(t).getFullYear() === year
}

// A goal that reached its card: past saving (unlocking, ready, bought, redeemed) or at 100 %, withdrawn excluded.
const reachedCard = (g) =>
  g.status !== 'withdrawn' &&
  (g.status === 'unlocking' || g.status === 'ready' || g.status === 'redeemed' || (g.targetNim > 0 && savedNim(g) >= g.targetNim))

// Everything the recap screen (part 4b) draws, worked out from the ledger, the gift tags, the earned total and the
// earned badges. All inputs are passed in so the function stays pure.
//   goals:   the goal ledger (listGoals).
//   gifts:   the gift-tag map { [goalId]: { state, name, ... } } (lib/gifts.js storage shape).
//   earned:  the earned total (lib/earned.js), a number or null.
//   badges:  earned badge ids: the dibs.badges record ({ [id]: {...} }) or an array of ids.
export function yearRecap({ goals = [], gifts = {}, earned = null, badges = [], now } = {}) {
  const { year } = recapWindow(now)
  const giftMap = gifts || {}
  goals = (goals || []).filter(isSavingGoal) // the recap is a saving story: instant-buy records never count

  // Saved this year, and the per-month breakdown.
  let saved = 0
  const months = new Array(12).fill(0)
  for (const g of goals) {
    for (const d of countedDeposits(g)) {
      const t = Date.parse(d.at)
      if (Number.isFinite(t) && new Date(t).getFullYear() === year) {
        saved += d.nim
        months[new Date(t).getMonth()] += d.nim
      }
    }
  }
  let best = null
  for (let i = 0; i < 12; i++) if (months[i] > 0 && (best === null || months[i] > months[best])) best = i

  // Goals made this year, and the earliest one.
  const madeGoals = goals.filter((g) => inYear(g.createdAt, year))
  const made = madeGoals.length
  let firstGoalAt = null
  for (const g of madeGoals) if (firstGoalAt === null || Date.parse(g.createdAt) < Date.parse(firstGoalAt)) firstGoalAt = g.createdAt

  // Goals that reached their card and had a counted deposit this year.
  const hasCountedThisYear = (g) => countedDeposits(g).some((d) => inYear(d.at, year))
  const reached = goals.filter((g) => reachedCard(g) && hasCountedThisYear(g)).length

  const runWeeks = longestRunWeeks(goals)

  // Cards bought this year (payment.at in the year), oldest first, and the gifts among them that were sent.
  const cardGoals = goals
    .filter((g) => g.payment && g.payment.at && inYear(g.payment.at, year))
    .sort((a, b) => Date.parse(a.payment.at) - Date.parse(b.payment.at))
  const cards = cardGoals.map((g) => ({ brandKey: g.brandKey || null, name: g.itemName, value: g.itemDetail, at: g.payment.at }))
  const giftsSent = cardGoals
    .map((g) => giftMap[g.id])
    .filter((tag) => tag && tag.state === 'sent')
    .map((tag) => ({ name: tag.name }))

  // A thin year with no card still has a hero: the saving goal holding the most NIM.
  let liveGoal = null
  if (!cards.length) {
    const best1 = goals
      .filter((g) => g.status === 'saving' && savedNim(g) > 0)
      .reduce((b, g) => (!b || savedNim(g) > savedNim(b) ? g : b), null)
    if (best1) {
      const counted = countedDeposits(best1).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
      liveGoal = {
        brandKey: best1.brandKey || null,
        name: best1.itemName,
        value: best1.itemDetail,
        saved: savedNim(best1),
        target: best1.targetNim,
        firstDepositAt: counted.length ? counted[0].at : null,
      }
    }
  }

  // The pool line. 2026 is Dibs's first partial year (it started in November 2026), so the figure is the whole earned
  // total. From the 2027 recap on, use the earnLog difference between the first and last point of the year instead
  // (so a multi-year wallet shows what grew THIS year, not since day one).
  const e = Number(earned)
  const pool = earned != null && Number.isFinite(e) && e > 0 ? e : null

  const badgeIds = Array.isArray(badges) ? badges.slice() : (badges && typeof badges === 'object' ? Object.keys(badges) : [])

  // Which cards have something to show.
  const cardsShown = []
  if (!(saved === 0 && made === 0)) cardsShown.push('saved')
  if (cards.length > 0 || liveGoal != null) cardsShown.push('cards')
  if (!(pool === null && badgeIds.length === 0)) cardsShown.push('pool')
  if (cardsShown.length > 0) cardsShown.push('share') // share closes the deck whenever at least one other card shows

  return { year, saved, months, best, made, reached, runWeeks, firstGoalAt, cards, giftsSent, liveGoal, pool, badges: badgeIds, cardsShown }
}

// Which year's recap this phone has already seen (so part 4b shows it once). A number or null.
const SEEN = 'dibs.yearSeen'
export function getYearSeen() {
  try { const v = localStorage.getItem(SEEN); return v == null ? null : Number(v) } catch { return null }
}
export function setYearSeen(year) {
  try { localStorage.setItem(SEEN, String(year)) } catch { /* storage blocked */ }
}

// Lab-only: force the window open (dibs.labYear) so part 4b can render the recap before 26 December. This phone only;
// part 4b reads labYearOn() to override recapWindow().on. Mirrors the holiday-slide lab flag (lib/season.js).
const LAB = 'dibs.labYear'
export const labYearOn = () => { try { return localStorage.getItem(LAB) === '1' } catch { return false } }
export const setLabYear = (on) => { try { if (on) localStorage.setItem(LAB, '1'); else localStorage.removeItem(LAB) } catch { /* storage blocked */ } }
