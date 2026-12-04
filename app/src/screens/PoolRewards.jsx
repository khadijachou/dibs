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
import { fmtDate, fmtDateYear, fmtEarned } from '../lib/format.js'
import { chartSeries, demoEarnLog, periodLine, steps, stepsByDay, useEarnLog } from '../lib/earnLog.js'
import { itemLabel } from '../lib/itemName.js'
import { goalBrand } from './Home.jsx'

const DAY = 864e5
const SENTINEL = String.fromCharCode(1) // unique marker for {nim}, so only the amount is drawn in mint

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

export default function PoolRewards() {
  const { t, lang, address, demo, back } = useApp()
  const [state, setState] = useState({ status: 'loading' })
  const [range, setRange] = useState('all')
  const [shown, setShown] = useState(5)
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
      <Shell t={t} back={back}>
        <Notice tone="info" title={t('err_NET_RPC_DOWN_title')} sub={t('err_NET_RPC_DOWN_sub')} actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: load }]} />
      </Shell>
    )
  }
  if (state.status === 'loading') return <Shell t={t} back={back}><Notice tone="wait" title={t('stake_reading')} /></Shell>

  const st = state.staker
  const switching = gate.paused
  const sum = stakeSummary(st, address, { switching })
  const now = Date.now()
  const earned = sum.earned
  const earnedKnown = earned != null && Number.isFinite(earned)
  const hasGap = sum.gap != null
  const inGoals = sum.inGoals
  const es = sum.state
  const firstMode = earnedKnown && earned === 0 && inGoals > 0 && es !== 'stopped'
  const noStake = !st || inGoals === 0

  const mode = hasGap ? 'hold' : !earnedKnown ? 'unknown' : noStake ? 'none' : firstMode ? 'first' : 'full'

  const userPool = currentPool()
  const userPoolChecked = checkedPool(userPool)
  const isGaruda = sameAddress(userPool, DEFAULT_POOL)
  const log = demo ? demoEarnLog(earned ?? 0, now) : stored
  const points = log?.points || []
  const since = sum.since

  return (
    <Shell t={t} back={back}>
      {/* Switching: the neutral note on top. */}
      {mode !== 'none' && switching && gate.pool && (
        <p className="po-note">{t('po_sw', { pool: gate.pool, time: gate.releaseAt != null ? timeText(gate.releaseAt, lang) : '' })}</p>
      )}

      {mode === 'none' ? (
        <section className="hero po-hero po-msg">
          <h3>{t('po_none_title')}</h3>
          <p>{noneBody(t, isGaruda)}</p>
        </section>
      ) : (
        <Hero
          t={t} lang={lang} mode={mode} switching={switching} es={es}
          earned={earned} since={since} block={state.block}
          isGaruda={isGaruda} userPoolChecked={userPoolChecked} points={points}
          lastPoint={points[points.length - 1]} now={now}
        />
      )}

      {mode === 'first' && (
        <section className="po-first">
          <h3>{t('po_first_title')}</h3>
          <p>{t('po_first_body')}</p>
        </section>
      )}

      {(mode === 'full' || mode === 'hold') && points.length >= 1 && (
        <AddingUp
          t={t} lang={lang} points={points} since={since} total={earned} now={now}
          range={range} setRange={setRange}
        />
      )}

      {mode === 'full' && <ByGoal t={t} lang={lang} byGoal={sum.byGoal} goals={listGoals(address)} />}

      {(mode === 'full' || mode === 'hold') && (
        <Visits t={t} lang={lang} points={points} shown={shown} setShown={setShown} />
      )}
    </Shell>
  )
}

function Shell({ t, back, children }) {
  return (
    <>
      <Header onBack={back} />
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

function Hero({ t, lang, mode, switching, es, earned, since, block, isGaruda, userPoolChecked, points, lastPoint, now }) {
  // The measured-period line (left) and Next (right); hidden when the log has one point.
  const period = points.length > 1 && earned != null ? periodLine(points, earned, now) : null
  const nextTime = nextRewardAt(block, now)
  const noNext = switching || es === 'stopped'
  let right = null
  if (!noNext) {
    if (isGaruda && nextTime != null) right = t('po_next_short', { time: timeText(nextTime, lang) })
    else if (userPoolChecked && !isGaruda) right = t('pool_pays_hours', { n: userPoolChecked.hours })
  }

  // The figure: the earned total (mint), 0 in first, the greyed last-noted total with "as of {when}" when unknown.
  let figure
  if (mode === 'unknown') {
    figure = lastPoint
      ? <><b className="po-total po-stale">{fmtEarned(lastPoint.earned, lang)} NIM</b><span className="po-asof">{t('po_as_of', { when: whenText(lastPoint.at, lang, now) })}</span></>
      : <b className="po-total po-stale">-</b>
  } else {
    figure = <b className="po-total">{fmtEarned(earned, lang)} NIM</b>
  }

  return (
    <section className="hero po-hero">
      <span className="po-label">{t('po_total')}</span>
      {figure}
      <span className="po-from"><i className={`dot${switching ? ' sw-off' : ''}`} aria-hidden="true" />{t('po_from', { pool: poolName() })} · {t('stake_since', { date: fmtDateYear(since, lang) })}</span>
      {period && (
        <div className="po-line">
          <span className="po-line-l">{period.kind === 'in7'
            ? amountLine(t, 'po_in7', {}, `${fmtEarned(period.nim, lang)} NIM`)
            : amountLine(t, 'po_since_line', { date: fmtDate(period.date, lang) }, `${fmtEarned(period.nim, lang)} NIM`)}</span>
          {right && <span className="po-line-r">{right}</span>}
        </div>
      )}
      {mode !== 'unknown' && es === 'partial' && <p className="po-sub">{t('po_partial')}</p>}
      {mode !== 'unknown' && es === 'stopped' && <p className="po-sub">{t('po_stopped')}</p>}
      {mode === 'hold' && <p className="po-sub">{t('gap_line')}</p>}
    </section>
  )
}

function AddingUp({ t, lang, points, since, total, now, range, setRange }) {
  const cs = chartSeries(points, { since, total, now, range })
  const first = points[0]
  const logAgeDays = first ? (now - first.at) / DAY : 0
  const showRange = logAgeDays >= 30
  const fill = cs.yMax > 0
  const W = 300, H = 112, PAD = 8
  const sx = (at) => (cs.x1 === cs.x0 ? W : ((at - cs.x0) / (cs.x1 - cs.x0)) * W)
  const sy = (earned) => H - PAD - (earned / cs.yMax) * (H - 2 * PAD)
  const line = (nodes) => nodes.map((p) => `${sx(p.at).toFixed(1)},${sy(p.earned).toFixed(1)}`).join(' ')
  const area = (nodes) => {
    if (nodes.length < 1) return ''
    const base = H - PAD
    return `M ${sx(nodes[0].at).toFixed(1)},${base} L ${nodes.map((p) => `${sx(p.at).toFixed(1)},${sy(p.earned).toFixed(1)}`).join(' L ')} L ${sx(nodes[nodes.length - 1].at).toFixed(1)},${base} Z`
  }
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
        {cs.dashed && <polyline className="po-svg-dash" fill="none" points={line([cs.dashed.from, cs.dashed.to])} />}
        {cs.segments.map((seg, i) => <path key={`f${i}`} className="po-svg-fill" d={fill ? area(seg) : ''} />)}
        {cs.segments.map((seg, i) => <polyline key={`l${i}`} className="po-svg-line" fill="none" pathLength="1" points={line(seg)} />)}
      </svg>
      <div className="po-chart-x">
        <span>{cs.dashed ? fmtDate(cs.dashed.from.at, lang) : ''}</span>
        <span className="po-today">{t('po_today')} · {fmtEarned(total, lang)} NIM</span>
      </div>
      {cs.dashed && <p className="po-cap">{t('po_dash', { date: fmtDate(points[0].at, lang) })}</p>}
      {threeOrFewer && <p className="po-cap">{t('po_fill')}</p>}
    </section>
  )
}

function ByGoal({ t, lang, byGoal, goals }) {
  const staked = goals.filter((g) => (g.status === 'saving' || g.status === 'unlocking') && savedNim(g) > 0)
  const rows = staked
    .map((g) => ({ g, nim: Number(byGoal?.[g.id] || 0) }))
    .filter((r) => r.nim >= 0.1)
    .sort((a, b) => b.nim - a.nim)
  if (staked.length <= 1 || rows.length === 0) return null
  const max = rows[0].nim || 1
  return (
    <section className="po-bygoal">
      <div className="po-sec-head"><h3>{t('po_bygoal')}</h3><span>{t('po_bygoal_sub')}</span></div>
      <ul className="po-goals">
        {rows.map(({ g, nim }) => (
          <li key={g.id}>
            <BrandLogo brand={goalBrand(g)} />
            <span className="po-goal-name">{itemLabel(t, g)}</span>
            <span className="po-goal-bar" aria-hidden="true"><i style={{ width: `${Math.max(6, (nim / max) * 100)}%` }} /></span>
            <span className="po-goal-amt">{t('po_about', { nim: fmtEarned(nim, lang) })}</span>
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
            <span className="po-visit-date">{fmtDateYear(r.at, lang)}</span>
            <span className="po-visit-amt">{fmtEarned(r.nim, lang)} NIM</span>
          </li>
        ))}
      </ul>
      {rows.length > shown && <button type="button" className="po-more" onClick={() => setShown((n) => n + 14)}>{t('po_more')}</button>}
    </section>
  )
}
