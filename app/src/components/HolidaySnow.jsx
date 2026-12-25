// Snow on Home (Dibs 2.1.12): 16 slow cream flakes behind the Home content, never over text or buttons (the layer sits
// at z-index -1 inside the isolated main). Shown only while the snow dates are live, the switch is on, and the phone is
// not asking for reduced motion (lib/holidayState.js holidaySnowOn, which also drives the @media opt-out in CSS). Home
// only. Decorative, so aria-hidden. The flake set is fixed (not random) so a screenshot is stable.
import { holidaySnowOn } from '../lib/holidayState.js'

// Sixteen flakes spread across the width, 5 to 9 px, 9 to 13 s fall, staggered (negative delays so some are mid-fall on
// the first paint), with a small sideways drift. Deterministic from the index.
const FLAKES = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 61 + 7) % 100, // spread, co-prime step so they do not line up
  size: 5 + (i % 5), // 5..9 px
  dur: 9 + (i % 5), // 9..13 s
  delay: -((i * 0.8) % 13).toFixed(2), // negative: already falling on load
  drift: ((i % 3) - 1) * 6, // -6, 0 or 6 px sideways
}))

export default function HolidaySnow() {
  if (!holidaySnowOn()) return null
  return (
    <div className="hol-snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <i
          key={i}
          className="flake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
          }}
        />
      ))}
    </div>
  )
}
