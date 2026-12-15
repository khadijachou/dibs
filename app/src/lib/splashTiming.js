// Splash timing and mode (screens/Splash.jsx), as pure helpers so they are tested without React or a clock.
//
// The splash is shown at least MIN_SPLASH_MS (never a flash), then leaves as soon as the app is ready; it does not
// wait for the current hop to finish (the exit blend still plays). splashExitAt turns the two timestamps into the
// moment the splash should leave: the later of "shown + minimum" and "ready".
export const MIN_SPLASH_MS = 800

// shownAt = when the splash first painted; readyAt = when the app became ready (both performance.now() style ms).
// Returns the timestamp at which the splash may exit: never before the minimum, never before ready.
export function splashExitAt(shownAt, readyAt) {
  return Math.max(shownAt + MIN_SPLASH_MS, readyAt)
}

// The splash's look for a given local time. night: 23:00 to 05:00 (05:00 exactly is day again). holiday: 11 to 31
// December. The two are independent; a December night is both (night wins the pose, the holiday still brings snow).
export function splashMode(now) {
  const hour = now.getHours()
  const month = now.getMonth() // 0 = January, 11 = December
  const day = now.getDate()
  const night = hour >= 23 || hour < 5
  const holiday = month === 11 && day >= 11 && day <= 31
  return { night, holiday }
}
