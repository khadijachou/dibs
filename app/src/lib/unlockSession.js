// A per-launch flag: an unlock step was sent or confirmed in this launch. Module-level, not storage, so it resets on
// reload. The welcome-back banner (lib/resumeBanner.js, screens/Goal.jsx) stays down once the user has acted this
// launch: the goal screen's own bottom button already continues the unlock, so the banner would be redundant.
let stepped = false
export const markUnlockStep = () => { stepped = true }
export const unlockSteppedThisSession = () => stepped
