// The Friends card on Home (Dibs 2.0): a one-time nudge to turn on Friends. The friends slide left the onboarding in
// 2.0, so the invitation moved to Home. Display only: the card opens the existing Friends turn-on flow (TurnOnSheet),
// and nothing here changes the Friends server or the turn-on logic.
//
// Two flags on the phone:
//   dibs.ob2         '1' once the 2.0 onboarding finished (screen 6 Get started, or Skip). Existing users never saw
//                    the new onboarding, so they never get this flag and never see the card.
//   dibs.friendsCard 'done' once the card was used (Turn on Friends) or closed (the cross), so it never comes back.
const OB2 = 'dibs.ob2'
const DONE = 'dibs.friendsCard'

const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

export const markOb2Done = () => write(OB2, '1')
export const ob2Done = () => read(OB2) === '1'
export const friendsCardDone = () => read(DONE) === 'done'
export const markFriendsCardDone = () => write(DONE, 'done')

// Pure rule: the card shows only for a phone that finished the 2.0 onboarding (ob2), has Friends off, has at least one
// goal, and has not already used or closed the card (done). Any missing piece hides it. goals may be the array or a
// count, so the test and the caller can pass either.
export function showFriendsCard({ ob2, friendsOn, goals, done }) {
  if (!ob2 || friendsOn || done) return false
  const n = Array.isArray(goals) ? goals.length : Number(goals) || 0
  return n > 0
}
