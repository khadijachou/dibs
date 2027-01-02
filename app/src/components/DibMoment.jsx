// Dib reacting to a moment on Home (Dibs 2.0 part 4c). When a moment is due, the Home Dib line switches for 2.5 s: the
// pose changes (a pose pop), the bubble shows the moment line, then it returns to its normal line. Voice plays once when
// Sound is on (a missing file is text only). Reduced motion: text switch only, no pose pop, the plain Mascot stays.
// Display only: everything is read from the moment queue the event screens already filled (lib/dibMoments.js).
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Dib } from './Dib.jsx'
import { DibSays } from './chunky.jsx'
import { fmtNim } from '../lib/format.js'
import { getGoal } from '../lib/goals.js'
import { brandByKey } from './FriendsParts.jsx'
import { friendInfo } from '../lib/friends.js'
import { DIBM_EVENT, MOMENTS, hasAmount, playMomentVoice, poseOf, takeMoment } from '../lib/dibMoments.js'

const reducedMotion = () => { try { return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) } catch { return false } }
const MOMENT_MS = 2500

// The bubble line for a moment. deposit_done and rewards_in prefix the amount: "+50,000 NIM. Nice! Every nut counts."
export function momentLine(t, m, amount, lang) {
  const base = t(`dib_m_${m}`)
  return hasAmount(m) && amount != null ? `+${fmtNim(Math.round(amount), lang)} NIM. ${base}` : base
}

// Takes the moment queue when Home shows (and when a new moment is enqueued while Home stays open), then holds it for
// 2.5 s. One moment at a time: a fresh one does not interrupt the one on screen; it is taken when this one ends.
export function useHomeMoment() {
  const { lang } = useApp()
  const [moment, setMoment] = useState(null)
  const busy = useRef(false)
  useEffect(() => {
    let timer = null
    const run = () => {
      if (busy.current) return
      const m = takeMoment()
      if (!m) return
      busy.current = true
      setMoment(m)
      playMomentVoice(m.m, lang)
      timer = setTimeout(() => { setMoment(null); busy.current = false; run() }, MOMENT_MS)
    }
    run()
    window.addEventListener(DIBM_EVENT, run)
    return () => { window.removeEventListener(DIBM_EVENT, run); if (timer) clearTimeout(timer) }
  }, [lang])
  return { moment, reduced: reducedMotion() }
}

// The Dib line that reacts. base = { text, pose, voice } for the normal (no-moment) line. When a moment is active the
// pose art and line switch; reduced motion keeps the base art and only switches the text.
export function DibSaysMoment({ moment, reduced, base, className = 'home-dib', size = 64 }) {
  const { t, lang, address } = useApp()
  const active = Boolean(moment)
  if (!active) return <DibSays className={className} layout="side" size={size} pose={base.pose} voice={base.voice} text={base.text} />
  const pose = moment.pose
  // Chip in (v2.2): the cp_moment line names the friend (from the cached friends list) and the brand (from the goal),
  // never from the moment alone. Any other moment uses momentLine.
  let text
  if (moment.m === 'cp_moment') {
    const name = friendInfo(moment.from)?.name || t('frd_title')
    const g = getGoal(address, moment.goalId)
    const brand = g?.brandName || brandByKey(g?.brandKey)?.name || ''
    text = t('cp_moment', { name, amount: fmtNim(Math.round(moment.amount || 0), lang), brand })
  } else if (moment.m === 'tg_moment') {
    // v2.2.2: a friend you chipped in to said thanks. The friend has no local goal for it, so the brand comes from the
    // moment's brand key; the owner's optional message follows in quotes.
    const name = friendInfo(moment.from)?.name || t('frd_title')
    const brand = brandByKey(moment.brand)?.name || ''
    text = t('tg_moment', { name, brand }) + (moment.msg ? ` “${moment.msg}”` : '')
  } else {
    text = momentLine(t, moment.m, moment.amount, lang)
  }
  const art = reduced ? null : <Dib pose={pose} size={size} />
  return <DibSays className={className} layout="side" size={size} pose={pose} voice={`m_${moment.m}`} art={art} pop={!reduced} text={text} />
}

// Lab "Dib moments" sample: one button per moment so each pose, line and (when the files land) voice can be seen and
// heard. It drives the reaction directly, with no queue and no once-per-goal gate, so every button replays.
export function LabDibMoments() {
  const { t, lang } = useApp()
  const [moment, setMoment] = useState(null)
  const reduced = reducedMotion()
  const timer = useRef(null)
  const play = (m) => {
    if (timer.current) clearTimeout(timer.current)
    const amount = hasAmount(m) ? 50000 : null
    setMoment(null)
    requestAnimationFrame(() => {
      setMoment({ m, amount, pose: poseOf(m) }) // retriggers the pop
      playMomentVoice(m, lang)
      timer.current = setTimeout(() => setMoment(null), MOMENT_MS)
    })
  }
  const base = { text: t('home_dib_start', { brand: 'Steam' }), pose: 'wave', voice: 'home_dib_start' }
  return (
    <div className="lab-moments">
      <DibSaysMoment moment={moment} reduced={reduced} base={base} />
      <div className="lab-moments-btns">
        {Object.keys(MOMENTS).map((m) => (
          <button key={m} type="button" className="btn ghost" onClick={() => play(m)}>{m}</button>
        ))}
      </div>
    </div>
  )
}
