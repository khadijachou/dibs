// A collection stamp (Dibs 2.0.2): a perforated postage stamp with the brand logo, in one of four states (got, got
// more than once, gold, saving, not yet). Display only: it draws a stamp record from lib/collection.js, the logo
// through BrandLogo (never redrawn). Small (48) in the Profile card, page (64, with a name and a state line) on the
// Collection page and in the stamp moment. A button when onClick is given (the page stamps route on tap), else a span.
import { useApp } from '../App.jsx'
import { BrandLogo } from './ui.jsx'
import { fmtDate } from '../lib/format.js'

// The state line under a page stamp, and its tone. Mirrors spec section 2 exactly.
export function stampStateLine(stamp, t, lang) {
  if (stamp.state === 'got') {
    if (stamp.gold) return { text: t('coll_gold', { n: stamp.count }), tone: 'gold' }
    if (stamp.count >= 2) return { text: t(stamp.count === 1 ? 'coll_cards_one' : 'coll_cards', { n: stamp.count }), tone: 'got' }
    return { text: t('coll_got_on', { date: fmtDate(stamp.date, lang) }), tone: 'got' }
  }
  if (stamp.state === 'saving') return { text: t('coll_saving_pct', { pct: stamp.pct }), tone: 'saving' }
  return { text: t('coll_not'), tone: 'muted' }
}

export default function Stamp({ stamp, size = 48, page = false, onClick, className = '', style, ...rest }) {
  const { t, lang } = useApp()
  const brandName = (stamp.brand?.name || stamp.key || '').replace(/ gift card$/i, '')
  const line = stampStateLine(stamp, t, lang)
  const label = `${brandName}, ${line.text}`
  // The ring/fill state class; the top-right badge (a check at one card, a pill "x{n}" from two).
  const stateCls = stamp.gold ? 'is-gold' : `is-${stamp.state}`
  const badge = stamp.state === 'got'
    ? (stamp.count >= 2
      ? <span className="coll-stamp-pill" aria-hidden="true">x{stamp.count}</span>
      : <span className="coll-stamp-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg></span>)
    : null

  const tile = (
    <span className="coll-stamp-perf" style={{ '--sz': `${size}px` }}>
      <span className="coll-stamp-inner"><BrandLogo brand={stamp.brand} /></span>
      {badge}
    </span>
  )
  const caption = page && (
    <>
      <span className="coll-stamp-name">{brandName}</span>
      <span className={`coll-stamp-state t-${line.tone}`}>{line.text}</span>
    </>
  )
  const cls = `coll-stamp ${stateCls}${page ? ' page' : ''}${className ? ` ${className}` : ''}`

  if (onClick) {
    return <button type="button" className={cls} style={style} aria-label={label} onClick={onClick} {...rest}>{tile}{caption}</button>
  }
  return <span className={cls} style={style} role="img" aria-label={label} {...rest}>{tile}{caption}</span>
}
