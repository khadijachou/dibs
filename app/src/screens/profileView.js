// Profile helpers (plain JS so node --test can load it). Display only: every answer comes from lib/rewards.js.
import { REWARD_IDS, active as rewardsActive, state as rewardState } from '../lib/rewards.js'

// The rewards ready to claim, in REWARD_IDS order: one claim banner each under the Profile header.
// None once the rewards program is over.
export function claimable({ badges = {}, goals = [], now = Date.now() } = {}) {
  if (!rewardsActive(now)) return []
  return REWARD_IDS.filter((id) => rewardState(id, { badges, goals, now }).state === 'claim')
}

// Dibs 2.0 part 6a: the statistics tiles on Profile (the chunky 2-column grid that replaced the numbers card).
// Pure: it decides which tiles show and what each one carries; the screen formats the numbers with the language.
// Always four tiles (Saved, Pool, Cards, Weeks in a row); with Friends on, Gifts sent is added, and Gifts received
// too once it is known (giftsIn not null). Each tile: { key, icon, tone, labelKey, ...value }.
//   Saved  (coral, coins):    kind 'nim', value = total saved NIM, fiat = true when a rate is given.
//   Pool   (mint, chart):     kind 'earned', value = earned (lib/earned.js). null -> "-"; 0 -> "0 NIM"; >0 -> "+N NIM".
//                             the value is drawn in mint; paused (a pool switch) is carried through, as on the Rewards page.
//   Cards  (butter, gift):    kind 'count', value = cards bought.
//   Weeks  (mint, calendar):  kind 'count', value = weeks in a row (xp.rhythm.weeks); its label is singular at 1.
//   Gifts received (mint, heart) / Gifts sent (coral, share): kind 'count', Friends on only.
export function profileTiles({ saved = 0, rate = null, earned = null, paused = false, cards = 0, weeks = 0, friendsOn = false, giftsIn = null, giftsOut = 0 } = {}) {
  const tiles = [
    { key: 'saved', icon: 'coins', tone: 'coral', kind: 'nim', value: saved, unit: true, fiat: rate != null, labelKey: 'prof_saved' },
    { key: 'pool', icon: 'chart', tone: 'mint', kind: 'earned', value: earned, unit: true, paused, valueTone: 'mint', labelKey: 'prof_pool_earned' },
    { key: 'cards', icon: 'gift', tone: 'butter', kind: 'count', value: cards, labelKey: 'prof_cards_s' },
    { key: 'weeks', icon: 'calendar', tone: 'mint', kind: 'count', value: weeks, labelKey: weeks === 1 ? 'prof_weeks_row_one' : 'prof_weeks_row' },
  ]
  if (friendsOn) {
    if (giftsIn != null) tiles.push({ key: 'giftsIn', icon: 'heartFilled', tone: 'mint', kind: 'count', value: giftsIn, labelKey: 'prof_gifts_recv_s' })
    tiles.push({ key: 'giftsOut', icon: 'share', tone: 'coral', kind: 'count', value: giftsOut, labelKey: 'prof_gifts_sent_s' })
  }
  return tiles
}

// The weekly streak row in the level card, from rhythm() (lib/xp.js) as the card already receives it.
// lit: bars lit out of 5 (the rhythm level); text: the weeks in a row, or the invitation when there are none;
// bonus: "+{pct}% XP" only while the level is above 0. Level and weeks can differ: a missed week lowers the
// level by one while the weeks count restarts.
export const STREAK_BARS = 5
export function streakView({ level = 0, weeks = 0 } = {}, t) {
  const lit = Math.max(0, Math.min(STREAK_BARS, level))
  if (!(weeks > 0)) return { lit, text: t('xp_streak_none'), bonus: null, none: true }
  return {
    lit,
    text: weeks === 1 ? t('xp_streak_one') : t('xp_streak', { weeks }),
    bonus: lit > 0 ? t('xp_streak_bonus', { pct: lit * 10 }) : null,
    none: false,
  }
}
