// The month-challenge badge art (Dibs 2.0 part 7a), used by the badge grid and the challenge card. A butter hexagon
// (the same shape as the medals) with the logo mascot inside and a coral three-letter month tag under it. The art is the
// same every month; only the tag changes. Greyed to 40 % when not earned. Display only: it draws, nothing else.
import { useApp } from '../App.jsx'
import { Mascot } from './ui.jsx'
import { HEX } from './Badge.jsx'
import { tagMonth } from '../lib/monthly.js'

export function MonthBadge({ monthKey, size = 58, earned = true, className = '' }) {
  const { lang } = useApp()
  const height = Math.round(size * 24 / 27)
  return (
    <span className={`mbadge${earned ? '' : ' mbadge-off'}${className ? ` ${className}` : ''}`} style={{ width: size, height }} aria-hidden="true">
      <svg className="mbadge-hex" viewBox="-1 -1 29 26" overflow="visible"><path d={HEX} fill="#FFC94D" /></svg>
      <Mascot className="mbadge-m" />
      <span className="mbadge-tag">{tagMonth(monthKey, lang)}</span>
    </span>
  )
}
