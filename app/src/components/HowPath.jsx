// How Dibs works, drawn as a path (the empty Home only, Dibs 2.0 part 5). Five round nodes down a zigzag: the first is
// a live step that opens the catalogue (coral, a START tag and a soft coral ring), the middle three are the quiet
// stages, the last is the butter gift. The nodes pop in one by one the first time the path scrolls into view; reduced
// motion shows them at rest. Display only: it draws, it never touches the chain, storage or the network.
// HowSteps (the four-step list) stays for the first-run pop-up and HowItWorks; this path is this screen's own.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Icon } from './ui.jsx'

const reduced = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }

// key drives the node colour (CSS); icon, title and sub from the shared hiw_* strings; off = the zigzag offset (px).
const NODES = [
  { key: 'start', icon: 'search', title: 'hiw_pick', sub: 'hiw_pick_sub', off: 0 },
  { key: 'add', icon: 'coins', title: 'hiw_add', sub: 'hiw_add_sub', off: 34 },
  { key: 'earn', icon: 'sparkle', title: 'hiw_earn', sub: 'hiw_earn_sub', off: 52 },
  { key: 'unlock', icon: 'shield', title: 'hiw_unlock', sub: 'hiw_unlock_sub', off: 34 },
  { key: 'card', icon: 'gift', title: 'hiw_card', sub: 'hiw_card_sub', off: 0 },
]

export default function HowPath({ onStart }) {
  const { t } = useApp()
  const ref = useRef(null)
  const [go, setGo] = useState(() => reduced())
  useEffect(() => {
    if (go) return undefined
    const el = ref.current
    if (!el || typeof IntersectionObserver !== 'function') { setGo(true); return undefined }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setGo(true); io.disconnect() } }, { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [go])
  return (
    <section className="he-path">
      <h3 className="he-sec-h">{t('hiw_title')}</h3>
      <ol ref={ref} className={`hp-list${go ? ' go' : ''}`}>
        {NODES.map((n, i) => {
          const node = (
            <span className={`hp-node hp-${n.key}`} style={{ marginLeft: n.off }}>
              {n.key === 'start' && <span className="hp-tag">{t('hiw_start')}</span>}
              <Icon name={n.icon} size={24} stroke={2.4} />
            </span>
          )
          const tx = <span className="hp-tx"><b>{t(n.title)}</b><small>{t(n.sub)}</small></span>
          return (
            <li key={n.key} className="hp-row" style={{ '--i': i }}>
              {n.key === 'start'
                ? <button type="button" className="hp-rowbtn" onClick={onStart}>{node}{tx}</button>
                : <>{node}{tx}</>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
