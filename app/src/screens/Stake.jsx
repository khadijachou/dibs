import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { itemLabel } from '../lib/itemName.js'
import { BrandLogo, Header, Icon, Notice, useFiat } from '../components/ui.jsx'
import { listGoals, savedNim } from '../lib/goals.js'
import { markDailyOpen } from '../lib/quests.js'
import { getBlockNumber, readStaker } from '../lib/nimiq.js'
import { stakeSummary } from '../lib/earned.js'
import { nextRewardAt } from '../lib/nextReward.js'
import { stageOf } from '../lib/unlockStage.js'
import { poolName } from '../lib/pace.js'
import { checkedPool, currentPool, DEFAULT_POOL, feeText, rememberPool, sameAddress } from '../lib/pools.js'
import { seenPool } from '../lib/poolsApi.js'
import { useSwitchController } from '../components/SwitchPool.jsx'
import { fmtDateYear, fmtEarned, fmtNim } from '../lib/format.js'
import { fmtFiatValue } from '../lib/fiatValue.js'
import { goalBrand } from './Home.jsx'
import { chainReleaseAt, readyTimeText, ReleaseClock, timeText } from '../components/ReleaseClock.jsx'
import WeekCard from '../components/WeekCard.jsx'
import { InsightsRow } from '../components/InsightsParts.jsx'
import { MIN_SHOWN, splitSegments, stakeSplit } from '../components/stakeSplit.js'
import { RestakeButton } from '../components/Restake.jsx'
import { KeepLink } from '../components/KeepInWallet.jsx'
import { pending } from '../lib/deposit.js'
import { isRestake, wholeGap } from '../lib/restake.js'
import { ConverterCard } from '../components/NimNumbers.jsx'

export default function Stake() {
  const { t, lang, address } = useApp()
  const [state, setState] = useState({ status: 'loading' }) // loading | down | ok
  // Switch pool (v1.9): the moving / ready / recovering banner and its sheets, and the "Change" entry in the Pool row.
  // onReload refreshes the figures after step 1 or step 2 lands. The controller does its own chain read.
  const sw = useSwitchController({ address, onReload: () => load() }) // eslint-disable-line no-use-before-define

  const load = useCallback(async () => {
    setState({ status: 'loading' })
    let st
    try { st = await readStaker(address) } catch { setState({ status: 'down' }); return }
    if (st?.delegation) rememberPool(st.delegation) // name the user's own pool everywhere (v1.5)
    // The block height, read once per load for the next-reward time. Unreadable: block stays null and Pool keeps
    // "Pays every 12 hours".
    let block = null
    try { block = Number(await getBlockNumber()) } catch { /* height unknown */ }
    setState({ status: 'ok', staker: st, releaseAt: await chainReleaseAt(st), block })
  }, [address])

  useEffect(() => { load() }, [load])
  // The restake band settles through the dibs:goals event (components/Restake.jsx): reload so the band and the figures
  // follow the chain once the NIM is back in staking.
  useEffect(() => {
    const onGoals = () => load()
    window.addEventListener('dibs:goals', onGoals)
    return () => window.removeEventListener('dibs:goals', onGoals)
  }, [load])
  useEffect(() => { markDailyOpen({ k: 'savings' }, listGoals(address)) }, [address]) // daily quest: Check your Savings

  const goals = listGoals(address)
  const unlocking = goals.filter((g) => g.status === 'unlocking')
  const active = goals.filter((g) => g.status !== 'redeemed' && g.status !== 'withdrawn')

  let body
  if (state.status === 'down') {
    body = <Notice tone="info" title={t('err_NET_RPC_DOWN_title')} sub={t('err_NET_RPC_DOWN_sub')} actions={[{ label: t('err_NET_RPC_DOWN_action'), onClick: load }]} />
  } else if (state.status === 'loading') {
    body = <Notice tone="wait" title={t('stake_reading')} />
  } else {
    const st = state.staker
    // During a pool switch the whole stake is inactive on purpose: pass the flag so no false gap or on-hold shows.
    const sum = stakeSummary(st, address, { switching: sw.switching })
    body = (
      <>
        {/* Switch pool (v1.9): the moving / ready / recovering card sits above everything. */}
        {sw.banner}
        {/* No staker at all: no top card, only the "Nothing staked yet" line. A stake that is only unlocking keeps it. */}
        {st && <StakeHero st={st} sum={sum} block={state.block} sw={sw} />}
        {/* The live NIM converter (v1.6.2): hides itself when no rate has ever been read. */}
        <ConverterCard />
        {unlocking.map((g) => <UnstakingCard key={g.id} goal={g} chainAt={state.releaseAt} retired={stageOf(st, savedNim(g)).current === 'remove'} />)}
        {!st && <p className="small">{t('stake_none')}</p>}
        {active.length > 0 && <WeekCard goals={active} />}
        <InsightsRow goals={goals} />
      </>
    )
  }

  return (
    <>
      <Header />
      <main className="screen">
        <h2 className="title">{t('tab_stake')}</h2>
        {body}
        <p className="small stake-line"><span className="stake-line-ic"><Icon name="info" size={16} /></span><span>{t('stake_line')}</span></p>
      </main>
      {sw.overlay}
    </>
  )
}

function UnstakingCard({ goal, chainAt, retired }) {
  const { t, lang, go } = useApp()
  const withdraw = goal.unlockMode === 'withdraw'
  return (
    <section className="card unstake">
      <span className="stake-label">{t('stake_row_leaving')}</span>
      <div className="unstake-top">
        <BrandLogo brand={goalBrand(goal)} />
        <div className="grow"><b>{itemLabel(t, goal)}</b><span className="small">{t('stake_unstaking', { nim: fmtNim(savedNim(goal), lang) })}</span></div>
      </div>
      {/* Timer and button on one row when they fit, stacked when they do not (container query in theme-dark.css). */}
      <div className="unstake-act">
        <div className="unstake-clock">
          <ReleaseClock goal={goal} chainAt={chainAt} retired={retired} />
          {/* Only with the chain's release time, while it is still ahead (never the fallback estimate). */}
          {!retired && chainAt != null && chainAt > Date.now() && <p className="small unstake-at">{t('unl_timer_ready', { time: readyTimeText(chainAt, lang) })}</p>}
        </div>
        <button type="button" className={`btn small ${withdraw ? 'mint' : 'gold'}`} onClick={() => go('unlock', { goalId: goal.id, mode: withdraw ? 'withdraw' : undefined })}>{t('stake_open_unlock')}</button>
      </div>
    </section>
  )
}

// Top card: Total saved, the split bar and its rows, then Earned so far and Pool. Display only: every figure comes from
// stakeSummary() (lib/earned.js); the split only subtracts them (components/stakeSplit.js).
function StakeHero({ st, sum, block, sw }) {
  const { t, lang, go, address } = useApp()
  const fiat = useFiat()
  const switching = sw?.switching
  // Under Pool: the time of the next reward (the next epoch boundary, lib/nextReward.js), in the phone's local time
  // through the app's clock formatter. Block height unknown: keep "Pays every 12 hours".
  const nextReward = nextRewardAt(block, Date.now())
  // The Pool line names the user's own pool (lib/pools.js currentPool). For Garuda Pool it keeps today's next-reward
  // line (the 49 minute payout delay was measured on Garuda only); for another checked pool it says "Pays every {n}
  // hours" with no time; for an unknown pool nothing shows under the name.
  const userPool = currentPool()
  const userPoolChecked = checkedPool(userPool)
  // A non-default checked pool shows its payout schedule and, when the fee is known (seen in the session's pool list),
  // its fee too (sw_pool_line). Garuda keeps its measured next-reward time.
  const seenFee = userPoolChecked ? seenPool(userPool)?.fee : null
  const feeTx = typeof seenFee === 'number' ? feeText(seenFee, lang) : null
  const poolSub = userPoolChecked && sameAddress(userPool, DEFAULT_POOL)
    ? (nextReward != null ? t('stake_next_reward', { time: timeText(nextReward, lang) }) : t('stake_pool_sub'))
    : userPoolChecked ? (feeTx ? t('sw_pool_line', { n: userPoolChecked.hours, fee: feeTx }) : t('pool_pays_hours', { n: userPoolChecked.hours }))
    : null
  const { total, earned, state: earnState, since, gap, gapExact } = sum
  // gap (lib/stakeGap.js): NIM the goals count that is not staked. When there is one, Total saved shows it too
  // (total + the exact gap, which is what the goals count), the split gets a butter "wallet" part, and a band names it.
  // gapExact is the same difference not rounded down, so the figures read as what the goals count (22,701, not 22,700);
  // the amount a restake sends stays the whole floored number.
  const hasGap = gap != null
  const totalSaved = hasGap ? total + gapExact : total
  // A restake in flight (components/Restake.jsx): the pending lock makes gap null, so the gap band would vanish. Keep a
  // "checking" band in its place, with the amount being staked, until the watcher settles it.
  const restaking = isRestake(pending.get(address)) ? pending.get(address) : null
  const split = stakeSplit(sum)
  const value = st ? fmtFiatValue(totalSaved, fiat, lang) : null
  // During a switch the whole stake is on its way to the new pool: one neutral "Moving to {pool}" row with the staked
  // total, so the split's "leaving" colours never read as a problem.
  const rows = switching
    ? [{ key: 'earning', label: t('sw_moving', { pool: sw.toName }), nim: split.total, always: true, neutral: true }]
    : [
        { key: 'earning', label: t('stake_row_earning'), nim: split.earning, always: true },
        { key: 'outside', label: t('stake_row_other'), nim: split.outside, note: t('stake_row_other_note') },
        { key: 'unlocking', label: t('stake_row_leaving'), nim: split.unlocking, note: t('stake_row_leaving_note') },
        ...(hasGap ? [{ key: 'wallet', label: t('stake_row_wallet'), nim: wholeGap(gapExact) }] : []),
      ].filter((r) => r.always || r.nim >= MIN_SHOWN)
  const segments = switching ? [{ key: 'earning', nim: split.total, share: 1 }] : splitSegments(split)
  // Earned so far (lib/earnState.js): unknown shows a dash, nothing earned yet shows "First reward", stopped (all NIM
  // leaving) keeps the figure. With no stake at all there is no reward to wait for: the figure stays. A gap puts it
  // on hold: Dibs cannot tell which goal each reward belongs to until all goal NIM is staked again.
  const first = !!st && earned === 0 && earnState !== 'stopped'
  return (
    <section className="hero stake-hero">
      <span className="stake-label">{t('stake_total_saved')}</span>
      <div className="stake-total">
        <span className="n">{fmtNim(totalSaved, lang)} NIM</span>
        {value && <span className="stake-fiat">{value}</span>}
      </div>
      {st && (
        <>
          {segments.length > 0 && (
            <div className="stake-bar" aria-hidden="true">
              {/* During a switch the whole bar is the neutral "Moving to {pool}" colour (nothing is earning). */}
              {segments.map((p) => <i key={p.key} className={`seg sp-${p.key}${switching ? ' sw-neutral' : ''}`} style={{ flexGrow: p.share }} />)}
            </div>
          )}
          <ul className="stake-rows">
            {rows.map((r) => (
              <li key={r.key} className={`sp-${r.key}${r.neutral ? ' sw-neutral' : ''}`}>
                <i className="sq" aria-hidden="true" />
                <span className="lbl">{r.label}{r.note && <small>{r.note}</small>}</span>
                <b className="amt">{fmtNim(r.nim, lang)} NIM</b>
              </li>
            ))}
          </ul>
          {hasGap && !restaking && (
            <div className="stake-gap">
              <span className="stake-gap-ic" aria-hidden="true"><Icon name="wallet" size={18} /></span>
              <div className="stake-gap-tx">
                <b>{t('gap_title', { gap: fmtNim(wholeGap(gapExact), lang) })}</b>
                <p>{t('gap_line')}{' '}<button type="button" className="stake-gap-why" onClick={() => go('faq', { open: 'gap' })}>{t('gap_why')}</button></p>
                <RestakeButton gapExact={gapExact} switching={switching} />
                <KeepLink gap={wholeGap(gapExact)} />
              </div>
            </div>
          )}
          {restaking && (
            <div className="stake-gap checking">
              <span className="stake-gap-ic" aria-hidden="true"><Icon name="wallet" size={18} /></span>
              <div className="stake-gap-tx">
                <b>{t('restake_checking_title', { n: fmtNim(restaking.nim, lang) })}</b>
                <p>{t('restake_checking_line')}</p>
                {/* Same button, still visible and disabled with its spinner, until the watcher settles the record.
                    No "Why?" link in the checking state. gapExact is null here; the pending restake drives the wait. */}
                <RestakeButton gapExact={null} switching={switching} />
              </div>
            </div>
          )}
        </>
      )}
      <div className="stake-facts">
        <div>
          <span>{t('stake_earned')}</span>
          {/* v1.10 "Your rewards": the figure opens the Rewards page (same number, same colour, also on hold). */}
          <button type="button" className="po-open" onClick={() => go('poolRewards')}>
            {hasGap ? <b className="on-hold">{t('stake_on_hold')}</b>
              : earned == null ? <b>-</b>
              : first ? <b className="first">{t('stake_first_reward')}</b>
              : <b className="mint">{fmtEarned(earned, lang)} NIM</b>}
            <Icon name="chevron" size={16} />
          </button>
          {!hasGap && earned != null && (first ? <span>{t('stake_first_reward_sub')}</span>
            : since && <span>{t('stake_since', { date: fmtDateYear(since, lang) })}</span>)}
        </div>
        <div>
          <span>{t('stake_pool')}</span>
          {/* During a switch nothing earns: the dot goes muted grey, the old pool name muted, and sw_status replaces the
              payout line. Change stays hidden (canChange is false while switching). */}
          <b className={switching ? 'sw-muted' : undefined}><i className={`dot${switching ? ' sw-off' : ''}`} aria-hidden="true" />{poolName()}</b>
          {switching ? <span>{t('sw_status')}</span> : poolSub && <span>{poolSub}</span>}
          {/* Switch pool (v1.9): hidden until the pools list loads; tapping opens the picker (or the Blocked sheet). */}
          {sw?.canChange && <button type="button" className="sw-change" onClick={sw.onChange}>{t('sw_change')}</button>}
        </div>
      </div>
    </section>
  )
}
