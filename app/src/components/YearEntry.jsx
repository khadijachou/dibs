// "Your year with Dibs" entry points (v1.11.1 part 4b): a card under the Home weekly recap, and a row in the Profile.
// Both show only inside the recap window (26 Dec to 15 Jan; the Lab can force it open). The Home card also hides once the
// recap has been seen (dibs.yearSeen); the Profile row stays available all through the window. Tapping opens the recap.
import { useApp } from '../App.jsx'
import { recapWindow, getYearSeen, labYearOn } from '../lib/yearRecap.js'

// The small tilted thumbnail: a coral-gradient card with the year and seven little month bars (one in butter), no ring.
function YearThumb({ year }) {
  return (
    <div className="yr-thumb" aria-hidden="true">
      <span className="yr-thumb-year">{year}</span>
      <div className="yr-thumb-bars">
        {[3, 5, 4, 7, 5, 6, 4].map((h, i) => <i key={i} className={i === 3 ? 'b' : ''} style={{ height: `${h * 10}%` }} />)}
      </div>
    </div>
  )
}

// Whether the recap is open now, and which year it is about.
function windowNow() {
  const now = Date.now()
  const { on, year } = recapWindow(now)
  return { open: on || labYearOn(), year }
}

// Home: a card under the weekly recap. Hidden once the recap has been seen this year.
export function YearHomeCard() {
  const { t, go } = useApp()
  const { open, year } = windowNow()
  if (!open || getYearSeen() === year) return null
  return (
    <button type="button" className="yr-entry" onClick={() => go('yearRecap')}>
      <YearThumb year={year} />
      <span className="yr-entry-mid">
        <b>{t('yr_entry', { year })}</b>
        <small>{t('yr_entry_sub')}</small>
      </span>
      <span className="yr-entry-see">{t('yr_see')}<i className="chev" aria-hidden="true">›</i></span>
    </button>
  )
}

// Profile: a row, always available through the window.
export function YearProfileRow() {
  const { t, go } = useApp()
  const { open, year } = windowNow()
  if (!open) return null
  return (
    <section className="prof-group yr-prof">
      <button type="button" className="frd-prof-row yr-prof-row" onClick={() => go('yearRecap')}>
        <YearThumb year={year} />
        <span className="frd-row-mid"><b>{t('yr_entry', { year })}</b><small>{t('yr_entry_sub')}</small></span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
    </section>
  )
}
