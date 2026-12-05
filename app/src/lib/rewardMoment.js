// The reward moment (v1.10.3): when Dibs opens and the pool-earned total grew enough since the previous opening, a
// short popup shows that growth counting up (components/RewardMoment.jsx), at most once per calendar day. On that launch
// it REPLACES the Welcome back overlay. This module is pure: the show rule and the launch order, so both can be tested
// in node. It never reads storage, the chain or a server, and sends nothing. The amount it decides on IS the Home
// "+X NIM earned since your last visit" growth (lib/earnLog.js launchGrowth): never a payout, never "your last reward".

// The staking badges (lib/badges.js group 'grow', "Earned from staking"). A newly earned one at this launch is folded
// into the popup instead of getting its own band.
export const GROW_BADGES = ['sprout', 'orchard', 'forest', 'canopy']

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// The local calendar date as "2026-12-05": the popup shows at most once per local day, and the day is marked (and read
// back as lastDay) with this. Local, so midnight is the user's midnight.
export function localDay(at = Date.now()) {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// How much the total must have grown for the popup to show, scaled to how much is staked toward goals so a small saver
// is not held to a large saver's bar: inGoals x 0.0002, floored at 0.1 NIM, capped at 1 NIM.
//   300 NIM -> 0.1, 2,500 -> 0.5, 5,000 and more -> 1.
export function threshold(inGoals) {
  const g = Number(inGoals) || 0
  return clamp(g * 0.0002, 0.1, 1)
}

// Show the popup only when ALL hold. Every input is decided by the caller (App.jsx) from the same read that feeds the
// Home line, so the two never disagree. growth is launchGrowth(earned, earnedAtLaunch(address)) (never negative; a drop
// or an unknown figure gives 0). reliable is the noteVisit test (earned a number, no stake gap, no pool switch, nothing
// settling) and not the "first" state. firstVisit is earnedAtLaunch(address) == null. today / lastDay are local date
// strings ("2026-12-05"); the day is marked only when the popup actually appears, so lastDay guards one popup a day.
// figureLate: the earned figure did not arrive within 1.2 s of the splash ending (then Welcome back shows instead).
export function shouldShow({
  growth, inGoals, reliable, firstVisit, today, lastDay, off, onHome, lab, pending, figureLate,
} = {}) {
  if (firstVisit) return false
  if (!reliable) return false
  if (!(Number(inGoals) > 0)) return false
  if (!(Number(growth) >= threshold(inGoals))) return false
  if (lastDay === today) return false
  if (off) return false
  if (!onHome) return false
  if (lab) return false
  if (pending) return false
  if (figureLate) return false
  return true
}

// The order of what a launch shows, as a small pure function (inputs: what is due; output: the order and whether the
// day is marked). It mirrors App.jsx so the wiring can be tested against it. `due`:
//   welcome      Welcome back would show (a returning user, on Home) when there is no popup.
//   popup        the reward popup is due (shouldShow was true).
//   whatsNew     the What's new sheet (big-update) is due this launch.
//   showMeAway   the user taps "Show me" on the What's new sheet and it opens another screen.
//   giftReveal / badgeBand / rankSheet   other launch overlays that are due.
// On a popup launch: splash, the What's new sheet first (the popup waits until it closes), then the popup, then anything
// that used to wait for Welcome back (it waits for the popup the same way). If "Show me" takes the user away, the popup
// is dropped for this launch and the day is NOT marked. On a launch with no popup, everything is exactly as in v1.10.2
// (Welcome back, the gift reveal, the What's new sheet, then the rank sheet). The day is marked only when the popup is
// in the order (RewardMoment writes dibs.rewardMomentDay when it appears).
export function launchSequence(due = {}) {
  const {
    welcome = false, popup = false, whatsNew = false, showMeAway = false,
    giftReveal = false, badgeBand = false, rankSheet = false,
  } = due
  const order = ['splash']
  const followers = () => {
    if (giftReveal) order.push('giftReveal')
    if (badgeBand) order.push('badgeBand')
    if (rankSheet) order.push('rankSheet')
  }
  if (popup) {
    if (whatsNew) {
      order.push('whatsNew')
      if (showMeAway) return { order, markDay: false } // navigated away: the popup is dropped, the day is not marked
    }
    order.push('popup')
    followers()
    return { order, markDay: true } // the day is marked when the popup appears
  }
  // No popup: Welcome back, exactly as in v1.10.2 (welcome, then the gift reveal, the What's new sheet, the rank sheet).
  if (welcome) order.push('welcomeBack')
  if (giftReveal) order.push('giftReveal')
  if (whatsNew) {
    order.push('whatsNew')
    if (showMeAway) return { order, markDay: false }
  }
  if (rankSheet) order.push('rankSheet')
  if (badgeBand) order.push('badgeBand')
  return { order, markDay: false }
}
