import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Header, Icon, Notice } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { Medal } from '../components/Badge.jsx'
import BadgeSheet from '../components/BadgeSheet.jsx'
import ShareRewards from '../components/ShareRewards.jsx'
import { listGoals, savedNim } from '../lib/goals.js'
import { getBlockNumber, readStaker } from '../lib/nimiq.js'
import { stakeSummary } from '../lib/earned.js'
import { BADGES, getBadges } from '../lib/badges.js'
import { nextRewardAt } from '../lib/nextReward.js'
import { checkedPool, currentPool, DEFAULT_POOL, sameAddress } from '../lib/pools.js'
import { poolName } from '../lib/pace.js'
import { timeText } from '../components/ReleaseClock.jsx'
import { clockTime } from '../components/releaseTime.js'
import { useSwitchGate } from '../components/SwitchPool.jsx'
import { fmtEarned, fmtNim } from '../lib/format.js'
import { chartSeries, demoEarnLog, nearestRead, periodLine, readablePoints, steps, stepsByDay, thinSegment, useEarnLog } from '../lib/earnLog.js'
import { detailText, itemName } from '../lib/itemName.js'
import { goalBrand } from './Home.jsx'

// The four "Earned from staking" medals (grow group), in order: sprout 10, orchard 100, forest 1,000, canopy 10,000.
const GROW = BADGES.filter((b) => b.group === 'grow')
// Garuda pays about every 12 hours (lib/pools.js); another checked pool carries its own hours in view.poolHours.
const GARUDA_HOURS = 12

const DAY = 864e5
const SENTINEL = String.fromCharCode(1) // unique marker for {nim}, so only the amount is drawn in mint
const NNBSP = /\u202f/g

// The app's short date, the one used elsewhere (e.g. components/InsightsParts.jsx): "Oct 25", fr "25 oct.", es "25 oct".
const fmtShort = (d, lang) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(new Date(d)).replace(NNBSP, ' ')

// The translated goal label the cards use: the brand name and the short plan label (v1.8.3), in the language.
const goalLabel = (t, g) => `${itemName(t, g, { title: true })} · ${detailText(t, g, { short: true })}`

// Split a string on its {nim}, so the amount can be coloured without rewording the string.
function amountLine(t, key, vars, amount) {
  const [before, after] = t(key, { ...vars, nim: SENTINEL }).split(SENTINEL)
  return <>{before}<b className="po-amt">{amount}</b>{after}</>
}

// {when}: "Wed 11:52 PM" within the last 6 days, else "Dec 2, 11:52 PM", in the app's time format.
function whenText(at, lang, now = Date.now()) {
  const time = clockTime(at, lang)
  if (at > now - 6 * DAY) return `${new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(new Date(at))} ${time}`
  return `${new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(new Date(at))}, ${time}`
}

// The one place every screen (and the Lab sample) gets its data: a plain `view` object. The default export reads the
// chain, the log and the switch state and builds the view; the Lab passes a sample view instead. No behaviour changes
// for a wallet, and a sample never reads the chain or touches storage.
//
// view: { earned, since, hasGap, inGoals, earnState, hasStaker, points, switching, switchPool, switchAt, nextAt,
//         isGaruda, poolHours, poolName, byGoalRows: [{ id, g, nim }], byGoalCount }
export default function PoolRewards() {
  const { t, lang, address, demo, back } = useApp()
  const [state, setState] = useState({ status: 'loading' })
  const gate = useSwitchGate(address)
  const stored = useEarnLog(address)

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    let st
    try { st = await readStaker(address) } catch { setState({ status: 'down' }); return }
    let block = null
    try { block = Number(await getBlockNumber()) } catch { /* height unknown */ }
    setState({ status: 'ok', staker: st, block })
  }, [address])
  useEffect(() => { load() }, [load])

  if (state.status === 'down') {
    return (
      <Shell t={t} onBack={back}>
        <Notice tone="info" title={t('err_NET_RPC_DOWN_title')} sub={t('err_NET_RPC_DOWN_sub')} actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: load }]} />
      </Shell>
    )
  }
  if (state.status === 'loading') return <Shell t={t} onBack={back}><Notice tone="wait" title={t('stake_reading')} /></Shell>

  const st = state.staker
  const switching = gate.paused
  const sum = stakeSummary(st, address, { switching })
  const now = Date.now()
  const log = demo ? demoEarnLog(sum.earned ?? 0, now) : stored
  const userPool = currentPool()
  const isGaruda = sameAddress(userPool, DEFAULT_POOL)
  const upc = checkedPool(userPool)
  const staked = listGoals(address).filter((g) => (g.status === 'saving' || g.status === 'unlocking') && savedNim(g) > 0)
  const byGoalRows = staked
    .map((g) => ({ id: g.id, g, nim: Number(sum.byGoal?.[g.id] || 0) }))
    .filter((r) => r.nim >= 0.1)
    .sort((a, b) => b.nim - a.nim)

  const view = {
    earned: sum.earned, since: sum.since, hasGap: sum.gap != null, inGoals: sum.inGoals, earnState: sum.state,
    hasStaker: !!st, points: log?.points || [], switching, switchPool: gate.pool, switchAt: gate.releaseAt,
    nextAt: isGaruda ? nextRewardAt(state.block, now) : null, isGaruda, poolHours: upc && !isGaruda ? upc.hours : null,
    poolName: poolName(), byGoalRows, byGoalCount: staked.length,
    // The reward badges on the page come from the app's own record (getBadges), so the page and Profile always agree.
    // The full goal list is for the badge sheet a tapped medal opens (the "With" fact and the claim program).
    badges: getBadges(), goals: listGoals(address),
  }
  return <RewardsScreen view={view} t={t} lang={lang} onBack={back} />
}

// Presentational: driven only by `view` (plus useState for the range and the visits count). No chain, no storage.
export function RewardsScreen({ view, t, lang, onBack, now = Date.now() }) {
  const [range, setRange] = useState('all')
  const [shown, setShown] = useState(5)
  const [sheet, setSheet] = useState(null) // the grow badge whose sheet is open, or null
  const [shareOpen, setShareOpen] = useState(false) // the share-image sheet

  const earned = view.earned
  const earnedKnown = earned != null && Number.isFinite(earned)
  const hasGap = view.hasGap
  const firstMode = earnedKnown && earned === 0 && view.inGoals > 0 && view.earnState !== 'stopped'
  const noStake = !view.hasStaker || view.inGoals === 0
  const mode = hasGap ? 'hold' : !earnedKnown ? 'unknown' : noStake ? 'none' : firstMode ? 'first' : 'full'

  const points = view.points || []
  const showChart = (mode === 'full' || mode === 'hold') && points.length >= 1 && earnedKnown
  const showByGoal = mode === 'full' && view.byGoalCount > 1 && (view.byGoalRows || []).length >= 1
  const showBadges = mode === 'full'
  const showVisits = mode === 'full' || mode === 'hold'
  const showHow = mode !== 'none'

  return (
    <Shell t={t} onBack={onBack}>
      {mode !== 'none' && view.switching && view.switchPool && (
        <p className="po-note">{t('po_sw', { pool: view.switchPool, time: view.switchAt != null ? timeText(view.switchAt, lang) : '' })}</p>
      )}

      {mode === 'none' ? (
        <ChunkyCard as="section" className="po-hero po-msg">
          <h3>{t('po_none_title')}</h3>
          <p>{noneBody(t, view.isGaruda)}</p>
        </ChunkyCard>
      ) : (
        <Hero t={t} lang={lang} view={view} mode={mode} points={points} now={now} />
      )}

      {/* First reward on its way: the only Dib on this page (stash pose), the existing title and sub in its bubble. */}
      {mode === 'first' && (
        <DibSays className="po-first" layout="side" size={64} art={<Dib pose="stash" size={64} />}
          text={<><span className="po-first-t">{t('po_first_title')}</span><span className="po-first-s">{t('po_first_body')}</span></>} />
      )}

      {showChart && <AddingUp t={t} lang={lang} points={points} since={view.since} total={earned} now={now} range={range} setRange={setRange} showTotal={mode !== 'hold'} />}
      {showByGoal && <ByGoal t={t} lang={lang} rows={view.byGoalRows} total={earned} />}
      {showBadges && <RewardBadges t={t} lang={lang} badges={view.badges || {}} total={earned} onOpen={setSheet} />}
      {/* Share: full state only (a measured total and curve to show); same sheet as before. */}
      {showBadges && (
        <ChunkyButton variant="secondary" className="po-share-btn" onClick={() => setShareOpen(true)}><Icon name="share" size={16} />{t('po_share')}</ChunkyButton>
      )}
      {showVisits && <Visits t={t} lang={lang} points={points} shown={shown} setShown={setShown} />}
      {showHow && <HowRewardsWork t={t} view={view} />}
      {sheet && <BadgeSheet id={sheet} badges={view.badges || {}} goals={view.goals || []} onClose={() => setSheet(null)} />}
      {shareOpen && <ShareRewards earned={earned} since={view.since} pool={view.poolName} points={points} onClose={() => setShareOpen(false)} />}
    </Shell>
  )
}

function Shell({ t, onBack, children }) {
  return (
    <>
      <Header onBack={onBack} />
      <main className="screen po-screen">
        <h2 className="po-h1">{t('po_title')}</h2>
        {children}
      </main>
    </>
  )
}

// po_none_body: "about twice a day" is true for Garuda only; for another checked pool the clause is dropped (the
// sentence ends after "starts paying"), the same cut in fr and es.
function noneBody(t, isGaruda) {
  const body = t('po_none_body')
  return isGaruda ? body : body.replace(/,[^,]*$/, '.')
}

function Hero({ t, lang, view, mode, points, now }) {
  const earned = view.earned
  const period = points.length > 1 && earned != null ? periodLine(points, now) : null
  // Hide the left part when it would just repeat the total (a new saver: the first noted point is the "since" date,
  // so the "since" sum is the whole total shown just above).
  const showPeriod = period && !(period.kind === 'since' && points[0] && points[0].earned < 0.01)
  const noNext = view.switching || view.earnState === 'stopped'
  let right = null
  if (!noNext) {
    // The same next-reward wording as Savings under Pool: the app's clock formatter and the "~".
    if (view.isGaruda && view.nextAt != null) right = t('po_next_short', { time: `~${timeText(view.nextAt, lang)}` })
    else if (!view.isGaruda && view.poolHours != null) right = t('pool_pays_hours', { n: view.poolHours })
  }

  // The dot by the pool name is green only while earning; grey while switching, stopped, on hold or earned unknown.
  const greyDot = view.switching || view.earnState === 'stopped' || mode === 'hold' || mode === 'unknown'

  // The figure: the earned total (mint); "On hold" on a gap; the greyed last-noted total with "as of {when}" when
  // unknown; 0 in first.
  const lastPoint = points[points.length - 1]
  const unit = <small>NIM</small>
  let figure
  if (mode === 'hold') figure = <b className="po-total po-hold">{t('stake_on_hold')}</b>
  else if (mode === 'unknown') {
    figure = lastPoint
      ? <><b className="po-total po-stale">{fmtEarned(lastPoint.earned, lang)}{unit}</b><span className="po-asof">{t('po_as_of', { when: whenText(lastPoint.at, lang, now) })}</span></>
      : <b className="po-total po-stale">-</b>
  } else figure = <b className="po-total">{fmtEarned(earned, lang)}{unit}</b>

  return (
    <ChunkyCard as="section" className="po-hero">
      <span className="po-label">{t('po_total')}</span>
      {figure}
      {/* "since {date}" is kept together (po-from-since nowrap), so a long line breaks after the dot, never inside the date. */}
      <span className="po-from"><i className={`dot${greyDot ? ' sw-off' : ''}`} aria-hidden="true" />{t('po_from', { pool: view.poolName })} ·{' '}<span className="po-from-since">{t('stake_since', { date: fmtShort(view.since, lang) })}</span></span>
      {mode !== 'hold' && showPeriod && (
        <div className="po-line">
          <span className="po-line-l">{period.kind === 'in7'
            ? amountLine(t, 'po_in7', {}, fmtEarned(period.nim, lang))
            : amountLine(t, 'po_since_line', { date: fmtShort(period.date, lang) }, fmtEarned(period.nim, lang))}</span>
          {right && <span className="po-line-r">{right}</span>}
        </div>
      )}
      {mode !== 'unknown' && view.earnState === 'partial' && <p className="po-sub">{t('po_partial')}</p>}
      {mode !== 'unknown' && view.earnState === 'stopped' && <p className="po-sub">{t('po_stopped')}</p>}
      {mode === 'hold' && <p className="po-sub">{t('gap_line')}</p>}
    </ChunkyCard>
  )
}

function AddingUp({ t, lang, points, since, total, now, range, setRange, showTotal }) {
  const cs = chartSeries(points, { since, total, now, range })
  const first = points[0]
  const showRange = first ? (now - first.at) / DAY >= 30 : false
  const W = 300, H = 112, PAD = 8
  const sx = (at) => (cs.x1 === cs.x0 ? W : ((at - cs.x0) / (cs.x1 - cs.x0)) * W)
  const sy = (earned) => H - PAD - (earned / cs.yMax) * (H - 2 * PAD)
  // Never emit NaN into the SVG: a node whose scaled coordinate is not finite is dropped, so a bad coordinate skips that
  // part of the drawing instead of writing "NaN,NaN" (which drew nothing at all).
  const xy = (p) => ({ x: sx(p.at), y: sy(p.earned) })
  const finite = (c) => Number.isFinite(c.x) && Number.isFinite(c.y)
  const line = (nodes) => nodes.map(xy).filter(finite).map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const area = (nodes) => {
    const cxy = nodes.map(xy).filter(finite)
    if (cxy.length < 2) return ''
    const base = H - PAD
    return `M ${cxy[0].x.toFixed(1)},${base} L ${cxy.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' L ')} L ${cxy[cxy.length - 1].x.toFixed(1)},${base} Z`
  }
  // A solid run narrower than ~12 px (one point, or a visit the same day as the last note) draws no line and no fill,
  // only a small mint dot at its last point, so it never reads as a thin vertical sliver (lib/earnLog.js thinSegment).
  const segs = cs.segments.map((seg) => {
    const span = sx(seg[seg.length - 1].at) - sx(seg[0].at)
    return { seg, thin: thinSegment(seg.length, span, 12) }
  })
  const threeOrFewer = points.length <= 3

  // --- Touch reading (v1.10.2): an HTML overlay over the SVG, so the dot stays round although the SVG stretches. ---
  const readable = readablePoints(cs)
  const [read, setRead] = useState(null)
  const plotRef = useRef(null)
  const downRef = useRef(false)
  // Reading a point by the x of a touch: x maps linearly to time, then snaps to the nearest readable point (no interpolation).
  const readClientX = useCallback((clientX) => {
    const el = plotRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (!rect.width) return
    const xf = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const r = nearestRead(readable, cs.x0 + xf * (cs.x1 - cs.x0))
    if (r) setRead(r)
  }, [readable, cs.x0, cs.x1])
  // Changing the range closes the reading (the x axis has moved).
  useEffect(() => { setRead(null) }, [range])
  // A tap anywhere outside the chart closes it.
  useEffect(() => {
    if (!read) return undefined
    const onDown = (e) => { if (plotRef.current && !plotRef.current.contains(e.target)) setRead(null) }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [read])
  const onDown = (e) => { downRef.current = true; readClientX(e.clientX) }
  const onMove = (e) => { if (downRef.current) readClientX(e.clientX) }
  const endDrag = () => { downRef.current = false }
  // The left and right keys move the reading from point to point.
  const onKey = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    if (!readable.length) return
    e.preventDefault()
    const dir = e.key === 'ArrowRight' ? 1 : -1
    let i = read ? readable.findIndex((r) => r.at === read.at && r.earned === read.earned) : (dir > 0 ? -1 : readable.length)
    i = Math.min(readable.length - 1, Math.max(0, i + dir))
    setRead(readable[i])
  }
  const px = read ? (sx(read.at) / W) * 100 : 0
  const py = read ? (sy(read.earned) / H) * 100 : 0
  const pillLeft = Math.min(82, Math.max(18, px))

  return (
    <ChunkyCard as="section" className="po-chart">
      <div className="po-chart-head">
        <h3>{t('po_run')}</h3>
        {showRange && (
          <div className="po-range" role="group">
            <button type="button" className={range === '30d' ? 'on' : ''} onClick={() => setRange('30d')}>{t('po_r30')}</button>
            <button type="button" className={range === 'all' ? 'on' : ''} onClick={() => setRange('all')}>{t('po_rall')}</button>
          </div>
        )}
      </div>
      <div className="po-plot">
        <div className="po-pill-row">
          {read && <span className="po-pill" role="status" style={{ left: `${pillLeft}%` }}>{t('po_read', { date: fmtShort(read.at, lang), nim: fmtEarned(read.earned, lang) })}</span>}
        </div>
        <div
          className="po-svgwrap" ref={plotRef} tabIndex={0} role="img" aria-label={t('po_run')}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={endDrag} onKeyDown={onKey}
        >
          <svg className="po-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {cs.dashed && line([cs.dashed.from, cs.dashed.to]).includes(' ') && <polyline className="po-svg-dash" fill="none" points={line([cs.dashed.from, cs.dashed.to])} />}
            {segs.map(({ seg, thin }, i) => (thin ? null : <path key={`f${i}`} className="po-svg-fill" d={area(seg)} />))}
            {segs.map(({ seg, thin }, i) => (thin ? null : <polyline key={`l${i}`} className="po-svg-line" fill="none" pathLength="1" points={line(seg)} />))}
            {segs.map(({ seg, thin }, i) => { const c = xy(seg[seg.length - 1]); return thin && finite(c) ? <circle key={`d${i}`} className="po-svg-dot" cx={c.x.toFixed(1)} cy={c.y.toFixed(1)} r="3" /> : null })}
          </svg>
          {read && <i className="po-guide" aria-hidden="true" style={{ left: `${px}%` }} />}
          {read && <i className="po-dot" aria-hidden="true" style={{ left: `${px}%`, top: `${py}%` }} />}
        </div>
      </div>
      <div className="po-chart-x">
        <span>{fmtShort(cs.x0, lang)}</span>
        <span className="po-today">{t('po_today')}{showTotal ? ` · ${fmtEarned(total, lang)} NIM` : ''}</span>
      </div>
      {cs.dashed && <p className="po-cap">{t('po_dash', { date: fmtShort(points[0].at, lang) })}</p>}
      {threeOrFewer && <p className="po-cap">{t('po_fill')}</p>}
    </ChunkyCard>
  )
}

// The reward badges card (v1.10.2): the four "Earned from staking" medals in a row, each with its name and threshold.
// Earned/locked comes from the app's own badge record (view.badges = getBadges), so the page and Profile always agree.
// Top right, one quiet fact: how far to the next tier (po_badge_next), or po_badge_all when all four are earned.
function RewardBadges({ t, lang, badges, total, onOpen }) {
  const next = GROW.find((b) => !badges[b.id])
  const remaining = next ? Math.max(0, Math.ceil(next.nim - (Number(total) || 0))) : 0
  return (
    <ChunkyCard as="section" className="po-badges">
      <div className="po-sec-head">
        <h3>{t('po_badges')}</h3>
        <span className="po-badge-next">{next ? t('po_badge_next', { nim: fmtNim(remaining, lang), badge: t(`badge_${next.id}`) }) : t('po_badge_all')}</span>
      </div>
      <ul className="po-medals">
        {GROW.map((b) => (
          <li key={b.id}>
            <button type="button" className="po-medal" onClick={() => onOpen(b.id)}>
              <Medal id={b.id} earned={Boolean(badges[b.id])} size={56} />
              <span className="po-medal-name">{t(`badge_${b.id}`)}</span>
              <span className="po-medal-th">{fmtNim(b.nim, lang)} NIM</span>
            </button>
          </li>
        ))}
      </ul>
    </ChunkyCard>
  )
}

// "How rewards work" (v1.10.2): a quiet block at the bottom, always visible. Three short lines with small icons and a
// link into the FAQ. Line 1 carries the pool's payout rhythm (Garuda 12 h, another checked pool its own hours) and is
// left out for a pool with no known rhythm. The link opens the FAQ on faq_16 (Faq already opens on one entry).
function HowRewardsWork({ t, view }) {
  const { go } = useApp()
  const hours = view.isGaruda ? GARUDA_HOURS : view.poolHours
  // Today's order: the pool rhythm (bell, left out for a pool with no known rhythm), the added-to-stake line (wallet),
  // the growth-between-visits line (chart). Each row: a bold title (po_how_t*) over the existing sentence (po_how_*).
  const rows = [
    hours != null && { ic: 'bell', tone: 'coral', title: t('po_how_t1'), sub: t('po_how_1', { n: hours }) },
    { ic: 'wallet', tone: 'butter', title: t('po_how_t2'), sub: t('po_how_2') },
    { ic: 'chart', tone: 'mint', title: t('po_how_t3'), sub: t('po_how_3') },
  ].filter(Boolean)
  return (
    <section className="po-how">
      <h3>{t('po_how')}</h3>
      <ChunkyCard className="po-how-card">
        <ul className="po-how-list">
          {rows.map((r) => (
            <li key={r.ic}>
              <span className={`po-how-ic tone-${r.tone}`} aria-hidden="true"><Icon name={r.ic} size={20} /></span>
              <span className="po-how-tx"><b>{r.title}</b><small>{r.sub}</small></span>
            </li>
          ))}
        </ul>
      </ChunkyCard>
      <ChunkyButton variant="secondary" className="po-how-faq" onClick={() => go('faq', { open: 16 })}>
        {t('po_how_faq')}<span className="chev" aria-hidden="true">›</span>
      </ChunkyButton>
    </section>
  )
}

function ByGoal({ t, lang, rows, total }) {
  const denom = total > 0 ? total : 1
  return (
    <section className="po-bygoal">
      <div className="po-sec-head"><h3>{t('po_bygoal')}</h3><span>{t('po_bygoal_sub')}</span></div>
      <ChunkyCard className="po-bygoal-card">
      <ul className="po-goals">
        {rows.map((r) => (
          <li key={r.id}>
            <BrandLogo brand={goalBrand(r.g)} />
            <div className="po-goal-top">
              <span className="po-goal-name">{goalLabel(t, r.g)}</span>
              <span className="po-goal-amt">{t('po_about', { nim: fmtEarned(r.nim, lang) })}</span>
            </div>
            {/* The filled part is the goal's share of the TOTAL (50 % of the total is half a bar). */}
            <span className="po-goal-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (r.nim / denom) * 100)}%` }} /></span>
          </li>
        ))}
      </ul>
      </ChunkyCard>
      <p className="po-cap">{t('po_bygoal_cap')}</p>
    </section>
  )
}

function Visits({ t, lang, points, shown, setShown }) {
  const rows = stepsByDay(steps(points))
  if (rows.length === 0) return null
  const list = rows.slice(0, shown)
  return (
    <section className="po-visits">
      <div className="po-sec-head"><h3>{t('po_visits')}</h3><span>{t('po_visits_sub')}</span></div>
      <ChunkyCard className="po-visit-card">
        <ul className="po-visit-list">
          {list.map((r) => (
            <li key={r.day}>
              <span className="po-visit-date">{fmtShort(r.at, lang)}</span>
              <span className="po-visit-amt">{fmtEarned(r.nim, lang)} NIM</span>
            </li>
          ))}
        </ul>
      </ChunkyCard>
      {rows.length > shown && <button type="button" className="po-more" onClick={() => setShown((n) => n + 14)}>{t('po_more')}</button>}
    </section>
  )
}
