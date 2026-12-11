// Tiny platform check, used by the Birthday date picker (screens/Plan.jsx). iOS commits the picked date on blur only
// (the native date dialog there keeps a stable input and reports the value when it closes); every other platform also
// commits on change, so Android, where the dialog can close while the input keeps focus, does not wait for a blur.
// Pure: it takes the user agent and maxTouchPoints, never touches navigator itself, so it is easy to test and safe
// where navigator is missing (the caller reads navigator once and guards for it).

// True for iPhone, iPad and iPod, and for an iPad that reports itself as "Macintosh" with a touch screen (iPadOS 13+
// does this). False for Android, desktop Chrome and Firefox, and Safari on a Mac without touch.
export function isIOS(ua, maxTouchPoints) {
  const s = String(ua || '')
  if (/iPhone|iPad|iPod/.test(s)) return true
  // iPadOS pretends to be a desktop Mac; a Mac with a touch screen is the tell (real Macs report 0 touch points).
  if (/Macintosh/.test(s) && Number(maxTouchPoints) > 1) return true
  return false
}
