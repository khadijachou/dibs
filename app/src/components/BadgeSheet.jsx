// The badge sheet, shared by Profile and the Rewards page (v1.10.2). Lifted out of screens/Profile.jsx unchanged, so
// its behaviour on Profile is exactly as before, including the claim-program branches (ClaimSheet). Both screens open it
// with the same props; closing it returns to whichever screen opened it. Dibs 2.0 part 27a redraws it in the chunky
// style (Medal with a soft glow, a ChunkyCard of detail rows, chunky Share and Close); every handler is unchanged.
import { useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet, Icon } from './ui.jsx'
import { ChunkyCard, ChunkyButton } from './chunky.jsx'
import { Medal, GROUP_COLORS } from './Badge.jsx'
import { MonthBadge } from './MonthBadge.jsx'
import { BADGES, isMonthBadge, monthBadgeKey } from '../lib/badges.js'
import { MONTHLY_TARGET, MONTHLY_XP, monthBadgeName } from '../lib/monthly.js'
import { CLAIM_EMAIL, REWARDS, active as rewardsActive, claimDetails, state as rewardState } from '../lib/rewards.js'
import { fmtDate, fmtNim } from '../lib/format.js'
import { itemLabel } from '../lib/itemName.js'
import { copyText } from '../lib/clipboard.js'

const longDate = (d, lang) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d)).replace(/ /g, ' ')

// One detail row: a 28 px track-fill tile icon, the label and its value. Rendered inside the ChunkyCard <dl>, split
// from its neighbours by a 2 px divider (the CSS draws the divider between rows).
function FactRow({ icon, label, value }) {
  return (
    <div className="bsheet-fact">
      <span className="bsheet-fact-ic" aria-hidden="true"><Icon name={icon} size={16} stroke={2.3} /></span>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

const xpPill = (text) => <span className="xp-pill bsheet-xp">{text}</span>

export default function BadgeSheet({ id, badges, goals, onClose }) {
  const { t, lang, shareBadge } = useApp()
  const [claim, setClaim] = useState(false)
  // Month-challenge badges (Dibs 2.0 part 7a) are not in BADGES: a small sheet with the art, how it is earned, the date
  // it was earned and its reward. No share (the share poster only draws the fixed medals) and no claim program.
  if (isMonthBadge(id)) {
    const key = monthBadgeKey(id)
    const monthRec = badges[id]
    const name = monthBadgeName(key, t, lang)
    const rows = []
    if (monthRec) rows.push({ icon: 'calendar', label: t('badge_earned_on'), value: longDate(monthRec.at, lang) })
    rows.push({ icon: 'sparkle', label: t('badge_reward'), value: xpPill(`${t('xp_plus', { n: MONTHLY_XP })} XP`) })
    return (
      <Sheet label={name} onClose={onClose}>
        <div className="bsheet-head">
          <span className="bsheet-medal" style={{ '--glow': '#FFC94D' }}>
            <MonthBadge monthKey={key} size={104} earned={Boolean(monthRec)} />
          </span>
          <h3 className="bsheet-name">{name}</h3>
          <p className="bsheet-desc">{t('badge_month_how', { n: MONTHLY_TARGET })}</p>
          {!monthRec && <span className="bsheet-locked">{t('badge_locked')}</span>}
        </div>
        <ChunkyCard as="dl" className="bsheet-facts">{rows.map((r, i) => <FactRow key={i} {...r} />)}</ChunkyCard>
        <ChunkyButton variant="secondary" size={56} onClick={onClose}>{t('ob_close')}</ChunkyButton>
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
  const tone = earned ? GROUP_COLORS[b.group].bg : null

  if (claim) return <ClaimSheet id={id} amount={amount} goals={goals} onClose={() => setClaim(false)} />

  // The detail rows that apply today (absent rows stay absent). Icons: calendar, gift, sparkle, chart, then the NIM
  // reward row (coins) when a claim program is live.
  const rows = []
  if (earned) rows.push({ icon: 'calendar', label: t('badge_earned_on'), value: longDate(rec.at, lang) })
  if (earned && goal) rows.push({ icon: 'gift', label: t('badge_with'), value: itemLabel(t, goal) })
  rows.push({ icon: 'sparkle', label: t('badge_reward'), value: xpPill(t('badge_reward_xp')) })
  if (earned && next) rows.push({ icon: 'chart', label: t('badge_next'), value: t(`badge_${next.id}`) })
  if (reward) rows.push({ icon: 'coins', label: t('rw_row'), value: t('rw_row_value', { amount }) })

  const shareBtn = (variant) => (
    <ChunkyButton variant={variant} size={56} className="bsheet-share" onClick={() => shareBadge(id)}>
      <Icon name="share" size={18} stroke={2.4} />{t('badge_share')}
    </ChunkyButton>
  )
  const note = <p className="small bsheet-note">{t('share_hint')}</p>
  const closeBtn = <ChunkyButton variant="secondary" size={56} onClick={onClose}>{t('ob_close')}</ChunkyButton>
  return (
    <Sheet label={name} onClose={onClose}>
      <div className="bsheet-head">
        <span className="bsheet-medal" style={tone ? { '--glow': tone } : undefined}>
          <Medal id={id} earned={earned} size={104} />
        </span>
        <h3 className="bsheet-name">{name}</h3>
        <p className="bsheet-desc">{t(`badge_${id}_how`)}</p>
        {!earned && <span className="bsheet-locked">{t('badge_locked')}</span>}
      </div>
      <ChunkyCard as="dl" className="bsheet-facts">{rows.map((r, i) => <FactRow key={i} {...r} />)}</ChunkyCard>
      {earned && reward ? (
        <>
          <ChunkyButton variant="primary" size={56} disabled={st.state === 'wait'} onClick={() => setClaim(true)}>
            {st.state === 'wait' ? t('rw_state_wait', { date: fmtDate(st.date, lang) }) : t('rw_claim_btn')}
          </ChunkyButton>
          <div className="bsheet-pair">{shareBtn('secondary')}{closeBtn}</div>
          {note}
        </>
      ) : earned ? (
        <>{shareBtn('primary')}{note}{closeBtn}</>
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
