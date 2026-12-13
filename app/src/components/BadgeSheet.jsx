// The badge sheet, shared by Profile and the Rewards page (v1.10.2). Lifted out of screens/Profile.jsx unchanged, so
// its behaviour on Profile is exactly as before, including the claim-program branches (ClaimSheet). Both screens open it
// with the same props; closing it returns to whichever screen opened it.
import { useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet } from './ui.jsx'
import { Medal } from './Badge.jsx'
import { MonthBadge } from './MonthBadge.jsx'
import { BADGES, isMonthBadge, monthBadgeKey } from '../lib/badges.js'
import { MONTHLY_TARGET, MONTHLY_XP, monthBadgeName } from '../lib/monthly.js'
import { CLAIM_EMAIL, REWARDS, active as rewardsActive, claimDetails, state as rewardState } from '../lib/rewards.js'
import { fmtDate, fmtNim } from '../lib/format.js'
import { itemLabel } from '../lib/itemName.js'
import { copyText } from '../lib/clipboard.js'

const longDate = (d, lang) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d)).replace(/ /g, ' ')

export default function BadgeSheet({ id, badges, goals, onClose }) {
  const { t, lang, shareBadge } = useApp()
  const [claim, setClaim] = useState(false)
  // Month-challenge badges (Dibs 2.0 part 7a) are not in BADGES: a small sheet with the art, how it is earned, the date
  // it was earned and its reward. No share (the share poster only draws the fixed medals) and no claim program.
  if (isMonthBadge(id)) {
    const key = monthBadgeKey(id)
    const monthRec = badges[id]
    const name = monthBadgeName(key, t, lang)
    return (
      <Sheet label={name} onClose={onClose}>
        <div className="bsheet-head">
          <MonthBadge monthKey={key} size={104} earned={Boolean(monthRec)} />
          <h3>{name}</h3>
          <p>{t('badge_month_how', { n: MONTHLY_TARGET })}</p>
          {!monthRec && <span className="bsheet-locked">{t('badge_locked')}</span>}
        </div>
        <dl className="facts">
          {monthRec && <div><dt>{t('badge_earned_on')}</dt><dd>{longDate(monthRec.at, lang)}</dd></div>}
          <div><dt>{t('badge_reward')}</dt><dd>{t('xp_plus', { n: MONTHLY_XP })} XP</dd></div>
        </dl>
        <button type="button" className="btn ghost" onClick={onClose}>{t('ob_close')}</button>
      </Sheet>
    )
  }
  const b = BADGES.find((x) => x.id === id)
  const rec = badges[id]
  const earned = Boolean(rec)
  const name = t(`badge_${id}`)
  const reward = REWARDS[id] && rewardsActive() ? REWARDS[id] : null
  const amount = reward ? fmtNim(reward.nim, lang) : ''
  const st = reward ? rewardState(id, { badges, goals }) : null
  const goal = rec?.goalId ? goals.find((g) => g.id === rec.goalId) : null
  const next = BADGES.find((x) => x.group === b.group && !badges[x.id])

  if (claim) return <ClaimSheet id={id} amount={amount} goals={goals} onClose={() => setClaim(false)} />

  const shareBtn = (cls) => <button type="button" className={cls} onClick={() => shareBadge(id)}>{t('badge_share')}</button>
  const hint = <p className="small">{t('share_hint')}</p>
  const closeBtn = <button type="button" className="btn ghost" onClick={onClose}>{t('ob_close')}</button>
  return (
    <Sheet label={name} onClose={onClose}>
      <div className="bsheet-head">
        <Medal id={id} earned={earned} size={104} />
        <h3>{name}</h3>
        <p>{t(`badge_${id}_how`)}</p>
        {!earned && <span className="bsheet-locked">{t('badge_locked')}</span>}
      </div>
      <dl className="facts">
        {earned && <div><dt>{t('badge_earned_on')}</dt><dd>{longDate(rec.at, lang)}</dd></div>}
        {earned && goal && <div><dt>{t('badge_with')}</dt><dd>{itemLabel(t, goal)}</dd></div>}
        <div><dt>{t('badge_reward')}</dt><dd>{t('badge_reward_xp')}</dd></div>
        {earned && next && <div><dt>{t('badge_next')}</dt><dd>{t(`badge_${next.id}`)}</dd></div>}
        {reward && <div className="rw"><dt>{t('rw_row')}</dt><dd>{t('rw_row_value', { amount })}</dd></div>}
      </dl>
      {earned && reward ? (
        <>
          <button type="button" className="btn" disabled={st.state === 'wait'} onClick={() => setClaim(true)}>
            {st.state === 'wait' ? t('rw_state_wait', { date: fmtDate(st.date, lang) }) : t('rw_claim_btn')}
          </button>
          <div className="bsheet-pair">{shareBtn('btn ghost')}{closeBtn}</div>
          {hint}
        </>
      ) : earned ? (
        <>{shareBtn('btn')}{hint}{closeBtn}</>
      ) : closeBtn}
    </Sheet>
  )
}

function ClaimSheet({ id, amount, goals, onClose }) {
  const { t, go, toast, walletAddress } = useApp()
  const lines = claimDetails(id, { goals, walletAddress, t })
  const copy = async () => { if (await copyText(lines.join('\n'))) toast(t('rw_copied')) }
  return (
    <Sheet title={t('rw_claim_title', { amount })} onClose={onClose}>
      <ol className="rw-steps">
        <li>{t('rw_step1', { badge: t(`badge_${id}`) })}</li>
        <li>{t('rw_step2', { email: CLAIM_EMAIL })}</li>
        <li>{t(`rw_step3_${id}`)}</li>
      </ol>
      <pre className="rw-box">{lines.join('\n')}</pre>
      <button type="button" className="btn" onClick={copy}>{t('rw_copy')}</button>
      <p className="small">{t('rw_address_note')} <button type="button" className="txt-link" onClick={() => go('legal', { page: 'rewards' })}>{t('rw_rules')}</button></p>
    </Sheet>
  )
}
