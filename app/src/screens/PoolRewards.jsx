import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Header, Icon, Notice } from '../components/ui.jsx'
import { listGoals, savedNim } from '../lib/goals.js'
import { getBlockNumber, readStaker } from '../lib/nimiq.js'
import { stakeSummary } from '../lib/earned.js'
import { nextRewardAt } from '../lib/nextReward.js'
import { checkedPool, currentPool, DEFAULT_POOL, sameAddress } from '../lib/pools.js'
import { poolName } from '../lib/pace.js'
import { timeText } from '../components/ReleaseClock.jsx'
import { clockTime } from '../components/releaseTime.js'
import { useSwitchGate } from '../components/SwitchPool.jsx'
import { fmtEarned } from '../lib/format.js'
import { chartSeries, demoEarnLog, periodLine, steps, stepsByDay, useEarnLog } from '../lib/earnLog.js'
import { detailText, itemName } from '../lib/itemName.js'
import { goalBrand } from './Home.jsx'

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
  }
  return <RewardsScreen view={view} t={t} lang={lang} onBack={back} />
}

// Presentational: driven only by `view` (plus useState for the range and the visits count). No chain, no storage.
export function RewardsScreen({ view, t, lang, onBack, now = Date.now() }) {
  const [range, setRange] = useState('all')
  const [shown, setShown] = useState(5)

  const earned = view.earned
  const earnedKnown = earned != null && Number.isFinite(earned)
  const hasGap = view.hasGap
  const firstMode = earnedKnown && earned === 0 && view.inGoals > 0 && view.earnState !== 'stopped'
  const noStake = !view.hasStaker || view.inGoals === 0
  const mode = hasGap ? 'hold' : !earnedKnown ? 'unknown' : noStake ? 'none' : firstMode ? 'first' : 'full'

  const points = view.points || []
  const showChart = (mode === 'full' || mode === 'hold') && points.length >= 1 && earnedKnown
  const showByGoal = mode === 'full' && view.byGoalCount > 1 && (view.byGoalRows || []).length >= 1
  const showVisits = mode === 'full' || mode === 'hold'

  return (
    <Shell t={t} onBack={onBack}>
      {mode !== 'none' && view.switching && view.switchPool && (
        <p className="po-note">{t('po_sw', { pool: view.switchPool, time: view.switchAt != null ? timeText(view.switchAt, lang) : '' })}</p>
      )}

      {mode === 'none' ? (
        <section className="hero po-hero po-msg">
          <h3>{t('po_none_title')}</h3>
          <p>{noneBody(t, view.isGaruda)}</p>
        </section>
      ) : (
        <Hero t={t} lang={lang} view={view} mode={mode} points={points} now={now} />
      )}

      {mode === 'first' && (
        <section className="po-first">
          <h3>{t('po_first_title')}</h3>
          <p>{t('po_first_body')}</p>
        </section>
      )}

      {showChart && <AddingUp t={t} lang={lang} points={points} since={view.since} total={earned} now={now} range={range} setRange={setRange} showTotal={mode !== 'hold'} />}
      {showByGoal && <ByGoal t={t} lang={lang} rows={view.byGoalRows} total={earned} />}
      {showVisits && <Visits t={t} lang={lang} points={points} shown={shown} setShown={setShown} />}
    </Shell>
  )
}

function Shell({ t, onBack, children }) {
  return (
    <>
      <Header onBack={onBack} />
      <main className="screen po-screen">
        <h2 className="title">{t('po_title')}</h2>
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
  let figure
  if (mode === 'hold') figure = <b className="po-total po-hold">{t('stake_on_hold')}</b>
  else if (mode === 'unknown') {
    figure = lastPoint
      ? <><b className="po-total po-stale">{fmtEarned(lastPoint.earned, lang)} NIM</b><span className="po-asof">{t('po_as_of', { when: whenText(lastPoint.at, lang, now) })}</span></>
      : <b className="po-total po-stale">-</b>
  } else figure = <b className="po-total">{fmtEarned(earned, lang)} NIM</b>

  return (
    <section className="hero po-hero">
      <span className="po-label">{t('po_total')}</span>
      {figure}
      <span className="po-from"><i className={`dot${greyDot ? ' sw-off' : ''}`} aria-hidden="true" />{t('po_from', { pool: view.poolName })} · {t('stake_since', { date: fmtShort(view.since, lang) })}</span>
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
    </section>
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
  // only a small mint dot at its last point, so it never reads as a thin vertical sliver.
  const segs = cs.segments.map((seg) => {
    const span = sx(seg[seg.length - 1].at) - sx(seg[0].at)
    return { seg, thin: seg.length < 2 || span < 12 }
  })
  const threeOrFewer = points.length <= 3
  return (
    <section className="card po-chart">
      <div className="po-chart-head">
        <h3>{t('po_run')}</h3>
        {showRange && (
          <div className="po-range" role="group">
            <button type="button" className={range === '30d' ? 'on' : ''} onClick={() => setRange('30d')}>{t('po_r30')}</button>
            <button type="button" className={range === 'all' ? 'on' : ''} onClick={() => setRange('all')}>{t('po_rall')}</button>
          </div>
        )}
      </div>
      <svg className="po-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {cs.dashed && line([cs.dashed.from, cs.dashed.to]).includes(' ') && <polyline className="po-svg-dash" fill="none" points={line([cs.dashed.from, cs.dashed.to])} />}
        {segs.map(({ seg, thin }, i) => (thin ? null : <path key={`f${i}`} className="po-svg-fill" d={area(seg)} />))}
        {segs.map(({ seg, thin }, i) => (thin ? null : <polyline key={`l${i}`} className="po-svg-line" fill="none" pathLength="1" points={line(seg)} />))}
        {segs.map(({ seg, thin }, i) => { const c = xy(seg[seg.length - 1]); return thin && finite(c) ? <circle key={`d${i}`} className="po-svg-dot" cx={c.x.toFixed(1)} cy={c.y.toFixed(1)} r="3" /> : null })}
      </svg>
      <div className="po-chart-x">
        <span>{fmtShort(cs.x0, lang)}</span>
        <span className="po-today">{t('po_today')}{showTotal ? ` · ${fmtEarned(total, lang)} NIM` : ''}</span>
      </div>
      {cs.dashed && <p className="po-cap">{t('po_dash', { date: fmtShort(points[0].at, lang) })}</p>}
      {threeOrFewer && <p className="po-cap">{t('po_fill')}</p>}
    </section>
  )
}

function ByGoal({ t, lang, rows, total }) {
  const denom = total > 0 ? total : 1
  return (
    <section className="po-bygoal">
      <div className="po-sec-head"><h3>{t('po_bygoal')}</h3><span>{t('po_bygoal_sub')}</span></div>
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
      <ul className="po-visit-list">
        {list.map((r) => (
          <li key={r.day}>
            <span className="po-visit-date">{fmtShort(r.at, lang)}</span>
            <span className="po-visit-amt">{fmtEarned(r.nim, lang)} NIM</span>
          </li>
        ))}
      </ul>
      {rows.length > shown && <button type="button" className="po-more" onClick={() => setShown((n) => n + 14)}>{t('po_more')}</button>}
    </section>
  )
}
