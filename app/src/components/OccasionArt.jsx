// v1.11.1 part 2 "Occasions": three small flat drawings in the brand colours (not line icons), shown on the Catalog
// occasion tiles and the chosen bar / Plan date row. Decorative: aria-hidden, the tile text carries the meaning.
// Also the small butter OccasionPill shown before the date on the Home card and the Goal hero (a tagged goal that is
// not a Friends gift; a gift goal keeps its own "For {name}" pill and never shows a second one).
import { useApp } from '../App.jsx'
import { giftOf } from '../lib/gifts.js'
import { getTag, tagLabelKey } from '../lib/occasions.js'

const DIMS = { tile: { w: 64, h: 46 }, small: { w: 34, h: 34 } }

// A wrapped gift: coral box, a lighter-coral lid, a butter ribbon and a two-loop butter bow.
function Gift() {
  return (
    <>
      <rect x="19" y="22" width="26" height="20" rx="2" fill="var(--gold)" />
      <rect x="16" y="15" width="32" height="8" rx="2" fill="#F2805F" />
      <rect x="29.5" y="15" width="5" height="27" fill="var(--butter)" />
      <path d="M32 14 C 23 5, 17 13, 29.5 15.5 Z" fill="var(--butter)" />
      <path d="M32 14 C 41 5, 47 13, 34.5 15.5 Z" fill="var(--butter)" />
      <circle cx="32" cy="14" r="3" fill="var(--butter)" />
    </>
  )
}

// One birthday candle: cream with mint stripes, on a small mint holder, a butter flame with a coral core.
function Birthday() {
  return (
    <>
      <rect x="23" y="37" width="18" height="5" rx="2.5" fill="var(--teal)" />
      <rect className="occ-cream" x="28" y="16" width="8" height="21" rx="1" />
      <rect x="28" y="22" width="8" height="3" fill="var(--teal)" />
      <rect x="28" y="29" width="8" height="3" fill="var(--teal)" />
      <ellipse cx="32" cy="11" rx="4" ry="6" fill="var(--butter)" />
      <ellipse cx="32" cy="12" rx="1.8" ry="3" fill="var(--gold)" />
    </>
  )
}

// A butter snowflake with a cream centre and three small dots around it. The butter uses currentColor so light mode
// can darken it (theme-light.css) when flat butter lacks contrast on the light card. No religious or national symbol.
function Holidays() {
  const cx = 32
  const cy = 23
  const R = 15
  const angles = [0, 60, 120, 180, 240, 300]
  const pt = (a, r) => [cx + r * Math.cos((a * Math.PI) / 180), cy - r * Math.sin((a * Math.PI) / 180)]
  return (
    <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" fill="none">
      {angles.map((a) => {
        const [tx, ty] = pt(a, R)
        const [bx, by] = pt(a, R * 0.62)
        const [l1x, l1y] = pt(a + 36, R * 0.9)
        const [r1x, r1y] = pt(a - 36, R * 0.9)
        return (
          <g key={a}>
            <line x1={cx} y1={cy} x2={tx} y2={ty} />
            <line x1={bx} y1={by} x2={l1x} y2={l1y} />
            <line x1={bx} y1={by} x2={r1x} y2={r1y} />
          </g>
        )
      })}
      <circle className="occ-cream" cx={cx} cy={cy} r="3.4" stroke="none" />
      {[30, 150, 270].map((a) => {
        const [dx, dy] = pt(a, R + 2)
        return <circle key={a} cx={dx} cy={dy} r="1.4" fill="currentColor" stroke="none" />
      })}
    </g>
  )
}

const ART = { gift: Gift, birthday: Birthday, holidays: Holidays }

export default function OccasionArt({ kind, size = 'tile' }) {
  const Shape = ART[kind]
  if (!Shape) return null
  const { w, h } = DIMS[size] || DIMS.tile
  return (
    <svg className={`occ-art occ-art-${kind}`} width={w} height={h} viewBox="0 0 64 46"
      preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <Shape />
    </svg>
  )
}

// The butter occasion pill on a goal's date line. null when the goal is a Friends gift (it keeps "For {name}") or has
// no occasion tag. Display only (lib/occasions.js).
export function OccasionPill({ goalId }) {
  const { t } = useApp()
  if (giftOf(goalId)) return null
  const key = tagLabelKey(getTag(goalId))
  if (!key) return null
  return <span className="occ-pill">{t(key)}</span>
}
