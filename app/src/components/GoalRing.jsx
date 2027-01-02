import { useEffect, useId, useRef, useState } from 'react'
import { Ring } from './ui.jsx'
import { burstSeen, markBurst } from '../lib/seen.js'
import { armBoardsGoalOffer } from '../lib/boards.js'
import { listGoals } from '../lib/goals.js'
import { waitingNim } from '../lib/chipIn.js'
import { ringWaitSegment } from '../lib/ringJoin.js'
import { useApp } from '../App.jsx'
import { fmtNim } from '../lib/format.js'
import { useXp } from '../lib/useXp.js'
import { getLook, LOOK_EVENT } from '../lib/looks.js'

// The goal ring (Home card, Goal screen) with the goal-complete burst. Display only.
// The burst plays once per goal (lib/seen.js dibs.seen.burst), the first time a ring shows the goal at 100 %: after the
// fill reaches 100 % (1.1 s when it fills on screen, as when a deposit lands; 250 ms when it opens already full).
// Until then the stroke stays coral; then: wrapper 1 -> 1.09 -> 1 (500 ms), stroke coral -> mint (350 ms), the %
// text mint, 16 dots out to 62-92 px (800 ms), drifting down and fading. Reduced motion: the colour change only.
const CORAL = '#E8482A'
const MINT = '#15896A'
const DOT_COLORS = ['#E8482A', '#FFC94D', '#2bc48f']
const DOTS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * 2 * Math.PI + (i % 2 ? 0.12 : -0.08)
  const r = 62 + ((i * 7) % 31) // 62 to 92 px
  return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, size: 5 + (i % 5), color: DOT_COLORS[i % 3] }
})

function useGoalBurst(goalId, full, onLiveReach) {
  const [phase, setPhase] = useState(() => (full && !burstSeen(goalId) ? 'wait' : 'idle')) // idle | wait | go
  const openedFull = useRef(full)
  const reachRef = useRef(onLiveReach)
  reachRef.current = onLiveReach
  useEffect(() => {
    if (!full) return undefined
    if (phase === 'idle') { if (!burstSeen(goalId)) setPhase('wait'); return undefined }
    if (phase !== 'wait') return undefined
    const live = !openedFull.current // filled on screen (a deposit this session), not opened already full
    const id = setTimeout(() => { markBurst(goalId); if (live) reachRef.current?.(); setPhase('go') }, openedFull.current ? 250 : 1100)
    return () => clearTimeout(id)
  }, [goalId, full, phase])
  return phase
}

// A ready goal (lib/readyState.js) draws its own ring in one colour: covered = full mint ring and "100%"; wallet / short =
// the saved part solid, the part still needed in the same colour at 30 %, and "+{gap}" over "NIM to add". No burst.
const R = 52
const C = 2 * Math.PI * R
function ReadyRing({ rs, size = 100, stroke = 12 }) {
  const { t, lang } = useApp()
  const savedPart = rs.kind === 'covered' ? 1 : Math.max(0, Math.min(1, rs.saved / rs.price))
  const label = rs.kind === 'covered' ? '100%' : `+${fmtNim(rs.gap, lang)} ${t('ready_to_add')}`
  return (
    <div className={`ring-wrap ready ready-${rs.kind}`}>
      <svg role="img" aria-label={label} width={size} height={size} viewBox="0 0 120 120">
        <circle className="ring-track" cx="60" cy="60" r={R} fill="none" strokeWidth={stroke} />
        {savedPart < 1 && (
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--rs)" strokeOpacity={0.3} strokeWidth={stroke}
            strokeDasharray={`${(C * (1 - savedPart)).toFixed(1)} ${C.toFixed(1)}`} strokeDashoffset={(-C * savedPart).toFixed(1)} transform="rotate(-90 60 60)" />
        )}
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--rs)" strokeWidth={stroke} strokeLinecap={savedPart < 1 ? 'butt' : 'round'}
          strokeDasharray={`${(C * savedPart).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 60 60)" />
      </svg>
      <div className="pct" aria-hidden="true">
        {rs.kind === 'covered' ? '100%' : <><span className="gap">+{fmtNim(rs.gap, lang)}</span><small>{t('ready_to_add')}</small></>}
      </div>
    </div>
  )
}

export default function GoalRing({ goal, pct, milestone = null, ready = null, size = 100, stroke = 12 }) {
  if (ready) return <ReadyRing rs={ready} size={size} stroke={stroke} />
  return <ProgressRing goal={goal} pct={pct} milestone={milestone} size={size} stroke={stroke} />
}

// The user's goal-ring style (lib/looks.js), live. A style never outlives its rank: getLook replaces a locked or
// unknown choice with the default (solid). Re-reads on a look change (equipping in My look) and on XP change (the level
// decides what is unlocked).
function useRingStyle() {
  const { address } = useApp()
  const { level } = useXp(address)
  const [, bump] = useState(0)
  useEffect(() => {
    const on = () => bump((n) => n + 1)
    window.addEventListener(LOOK_EVENT, on)
    return () => window.removeEventListener(LOOK_EVENT, on)
  }, [])
  return getLook(level).ring
}

// A styled saving ring (lib/looks.js RINGS, never solid, never at 100 %): the same R=52 arc as the default ring, but
// the progress is painted through a mask so the "how much" (the mask arc, animated like the default fill) is kept
// apart from the "pattern" (segments for steps, dots for dots, a soft glow for glow, gold for gold, a gradient for
// sunset). Display only. The percent text, milestone pulse, burst and the ready/full ring are unchanged.
const STYLE = {
  gold: { paint: '#E9B213', cap: 'round' },
  glow: { paint: CORAL, cap: 'round', glow: true },
  steps: { paint: CORAL, cap: 'butt', dash: '8 2' }, // 10 segments over pathLength 100
  dots: { paint: CORAL, cap: 'round', dash: '0.8 4' },
  sunset: { paint: 'gradient', cap: 'round', grad: ['#E8482A', '#FFC94D'] },
}
export function StyleRing({ value, size = 100, style = 'gold', stroke = 12 }) {
  const uid = useId().replace(/[^a-z0-9]/gi, '')
  const cfg = STYLE[style] || STYLE.gold
  const v = Math.max(0, Math.min(1, value))
  const maskId = `lkm-${uid}`
  const gradId = `lkg-${uid}`
  const paint = cfg.paint === 'gradient' ? `url(#${gradId})` : cfg.paint
  return (
    <svg role="img" aria-label={`${Math.round(v * 100)}%`} width={size} height={size} viewBox="0 0 120 120">
      <defs>
        {cfg.grad && (
          <linearGradient id={gradId} x1="0" y1="120" x2="120" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={cfg.grad[0]} /><stop offset="1" stopColor={cfg.grad[1]} />
          </linearGradient>
        )}
        <mask id={maskId}>
          <circle cx="60" cy="60" r={R} fill="none" stroke="#fff" strokeWidth={stroke + 1} pathLength={100}
            strokeDasharray={`${(v * 100).toFixed(2)} 100`} strokeLinecap="butt" transform="rotate(-90 60 60)"
            style={{ transition: 'stroke-dasharray 600ms ease' }} />
        </mask>
      </defs>
      <circle className="ring-track" cx="60" cy="60" r={R} fill="none" strokeWidth={stroke} />
      <g mask={`url(#${maskId})`} className={cfg.glow ? 'lk-ring-glow' : undefined}>
        <circle cx="60" cy="60" r={R} fill="none" stroke={paint} strokeWidth={stroke} pathLength={100}
          strokeDasharray={cfg.dash || undefined} strokeLinecap={cfg.cap} transform="rotate(-90 60 60)" />
      </g>
    </svg>
  )
}

function ProgressRing({ goal, pct, milestone, size = 100, stroke = 12 }) {
  const { address, t } = useApp()
  const full = pct >= 1
  // First deposit (2.1.16): a saving goal with nothing saved shows "Not started" in the ring centre instead of "0%".
  const notStarted = goal?.status === 'saving' && pct <= 0
  // A deposit this session that takes this goal to 100 % arms the one-time leaderboards offer (lib/boards.js decides
  // whether it is the first reached goal on this device).
  const phase = useGoalBurst(goal.id, full, () => armBoardsGoalOffer(goal.id, listGoals(address)))
  const mint = full && phase !== 'wait'
  const ring = useRingStyle()
  const styled = !mint && ring !== 'solid' // default (solid) and the full/mint ring stay exactly as before
  // Chip in (v2.2, option A): a light mint segment right after the staked arc, length = waiting NIM / target, capped so
  // the staked arc plus the segment never passes 100 %. The percent text and every count stay staked-only. Home and details.
  const waiting = goal.targetNim > 0 && goal.status === 'saving' ? waitingNim(goal.id) : 0
  const segPct = waiting > 0 ? Math.min((waiting / goal.targetNim) * 100, Math.max(0, 100 - pct * 100)) : 0
  // v2.2.2 ring join: start the waiting segment after the coral arc's round cap (lib/ringJoin.js), butt-capped, so the
  // two never overlap; null when the segment would sit entirely under the cap.
  const seg = segPct > 0 ? ringWaitSegment(pct, segPct, stroke) : null
  return (
    <div className={`ring-wrap${milestone ? ' ms-pulse' : ''}${phase === 'go' ? ' burst' : ''}${styled ? ` lk-ring lk-ring-${ring}` : ''}`}>
      {styled
        ? <StyleRing value={pct} size={size} style={ring} stroke={stroke} />
        : <Ring value={pct} size={size} stroke={stroke} label={`${Math.round(pct * 100)}%`} track="var(--ring-track)" color={mint ? MINT : CORAL} />}
      {seg && (
        <svg className="cp-ring-wait" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(43,196,143,.55)" strokeWidth={stroke} pathLength={100}
            strokeDasharray={`${seg.length.toFixed(2)} 100`} strokeDashoffset={seg.offset.toFixed(2)} strokeLinecap="butt" transform="rotate(-90 60 60)" />
        </svg>
      )}
      <div className={`pct${notStarted ? ' fd-ns' : ''}`}>{notStarted ? t('fd_not_started') : `${Math.round(pct * 100)}%`}</div>
      {phase === 'go' && (
        <div className="burst-dots" aria-hidden="true">
          {DOTS.map((d, i) => (
            <i key={i} style={{ '--dx': `${d.dx.toFixed(1)}px`, '--dy': `${d.dy.toFixed(1)}px`, width: d.size, height: d.size, background: d.color }} />
          ))}
        </div>
      )}
    </div>
  )
}
