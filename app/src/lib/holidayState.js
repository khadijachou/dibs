// Holiday touch (2.1.12): the "is this holiday flourish live right now" gates. Impure by design (new Date, matchMedia,
// the stored switch) so it is not unit-tested; the date logic it leans on is pure and tested in holiday.test.js. One
// place decides each flourish, so the avatar overlay, the shared PNG, the snow, the wrap and the banners all agree.
import { holidayOn, snowOn, holidayLine } from './holiday.js'
import { getHolidayOn } from './looks.js'

const reduced = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// The hat (avatar overlay and the shared 96px PNG): the dates are live AND the switch is on.
export const holidayHatOn = (date = new Date()) => holidayOn(date) && getHolidayOn()
// The snow on Home: its own (shorter) window, the switch on, and the phone not asking for reduced motion.
export const holidaySnowOn = (date = new Date()) => snowOn(date) && getHolidayOn() && !reduced()
// The gift wrap and the two photo banners read the date alone; the switch does not touch them (spec section 4).
export const holidayDateOn = (date = new Date()) => holidayOn(date)

// Dib's holiday-line slot, once per session. Returns 'xmas' | 'ny' | null; latches so the line shows at most once a
// launch (like takeWelcomeBack), then Home reverts to the normal line after 4 s. Date-only: the switch governs the hat
// and the snow, not Dib's greeting.
let HOL_SHOWN = false
export function takeHolidayLine(date = new Date()) {
  if (HOL_SHOWN) return null
  const token = holidayLine(date)
  if (!token) return null
  HOL_SHOWN = true
  return token
}
// Test / Lab helper: forget the session latch.
export const _resetHolidayLine = () => { HOL_SHOWN = false }
