// Splash timing and mode (screens/Splash.jsx), as pure helpers so they are tested without React or a clock.
//
// The splash is shown at least its minimum (never a flash), then leaves as soon as the app is ready; it does not
// wait for the current hop to finish (the exit blend still plays). splashExitAt turns the two timestamps into the
// moment the splash should leave: the later of "shown + minimum" and "ready".
// The minimum is 2 s with normal motion (v2.1.4: long enough to see one Dib hop and the cards bob), and the 800 ms
// floor with reduced motion (it still leaves as soon as ready, just never a flash). Both count from launch.
export const MIN_SPLASH_MS = 800
export const MIN_SPLASH_FULL_MS = 2000

// The splash's minimum visible time for this launch: the 800 ms floor under reduced motion, the full 2 s otherwise.
export function splashMinMs(reduced) {
  return reduced ? MIN_SPLASH_MS : MIN_SPLASH_FULL_MS
}

// When the minimum starts counting (v2.1.8). For a returning user with normal motion it starts when connect() resolves,
// so the splash is seen for the full 2 s AFTER Nimiq Pay's Connect popup closes (the user tapped Connect, or the host
// connected with no popup), then leaves as soon as the app is ready. Reduced motion (the 800 ms floor) and the first run
// (onboarding) keep counting from launch, unchanged. true = start at connect(); false = start at launch (mount).
export function splashMinFromConnect({ reduced, onboarded } = {}) {
  return !reduced && Boolean(onboarded)
}

// shownAt = when the splash first painted; readyAt = when the app became ready (both performance.now() style ms);
// min = this launch's minimum (splashMinMs). Returns the timestamp at which the splash may exit: never before the
// minimum, never before ready.
export function splashExitAt(shownAt, readyAt, min = MIN_SPLASH_FULL_MS) {
  return Math.max(shownAt + min, readyAt)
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
