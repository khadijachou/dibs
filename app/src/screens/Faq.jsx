import { useEffect, useRef } from 'react'
import { useApp } from '../App.jsx'
import { Header } from '../components/ui.jsx'

// The FAQ, moved out of More (More > FAQ). Numbered entries use faq_<n>q / faq_<n>a; named ones faq_<name>_q /
// faq_<name>_a (card versions, after FAQ 10; the gap, last). Shown numbered in this order.
export const FAQ = [1, 2, 3, 4, 5, 'now', 6, 'unlock_when', 7, 8, 9, 10, 'region', 11, 'friends', 'chip', 'gap', 'insights', 12, 13, 14, 15, 16]
const qKey = (n) => (typeof n === 'number' ? `faq_${n}q` : `faq_${n}_q`)
const aKey = (n) => (typeof n === 'number' ? `faq_${n}a` : `faq_${n}_a`)

// Dibs 2.0 part 20: each question is a chunky row with a numbered badge (coral / mint / butter, cycling) and a +/-
// square; the open one is mint-bordered, its answer indented under the question text. Display only: the toggle is the
// native <details>/<summary> as before, and the "open" deep link still opens and scrolls to its question.
// open: an entry key (e.g. 'gap') to open and scroll into view (Savings' "Why?" link). Without it, all closed as before.
export default function Faq({ open = null }) {
  const { t, back, canGoBack } = useApp()
  const openRef = useRef(null)
  useEffect(() => {
    const el = openRef.current
    if (!open || !el) return
    el.open = true
    el.scrollIntoView({ block: 'center' })
  }, [open])
  return (
    <>
      <Header onBack={canGoBack ? back : undefined} />
      <main className="screen">
        <h2 className="title rd-title">{t('more_faq')}</h2>
        <div className="rd-faq-list">
          {FAQ.map((n, i) => (
            <details key={n} ref={n === open ? openRef : undefined} className={`rd-faq tone-${i % 3}`}>
              <summary className="rd-faq-q">
                <span className="rd-faq-badge" aria-hidden="true">{i + 1}</span>
                <span className="rd-faq-qt">{t(qKey(n))}</span>
                <span className="rd-faq-pm" aria-hidden="true" />
              </summary>
              <p className="rd-faq-a">{t(aKey(n))}</p>
            </details>
          ))}
        </div>
      </main>
    </>
  )
}
