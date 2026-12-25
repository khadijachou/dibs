// My look (route myLook, back to Profile): a preview at the top, then three cards of tiles (Accent, Avatar frame, Goal
// ring). A tap equips at once and saves (lib/looks.js). Looks only: no XP, nothing else changes.
import { useState } from 'react'
import { useApp } from '../App.jsx'
import { Header, Ring, Icon } from '../components/ui.jsx'
import { ChunkyCard, ChunkyButton } from '../components/chunky.jsx'
import { AnimalAvatar } from '../components/Avatar.jsx'
import { AvatarSection } from '../components/AvatarParts.jsx'
import { getAvatar } from '../lib/avatars.js'
import { StyleRing } from '../components/GoalRing.jsx'
import { LookGrid, accentClass, useLook, GiftBannerSheet } from '../components/LookParts.jsx'
import { useXp } from '../lib/useXp.js'
import { getName } from '../lib/name.js'
import { setLook, resetLook, isDefaultLook, accentChoice, getHolidayOn, setHolidayOn } from '../lib/looks.js'
import { syncLookQuiet } from '../lib/friends.js'
import { holidayHatOn, holidayDateOn } from '../lib/holidayState.js'

export default function MyLook() {
  const { t, address, walletAddress, back } = useApp()
  const { level, rank } = useXp(address)
  const look = useLook(level)
  const name = getName()
  const [gbOpen, setGbOpen] = useState(false)
  // Equip and save at once; if Friends is on and the accent or frame is shared (R1), send the change too.
  const pick = (kind, id) => { setLook(kind, id, level); if (kind !== 'ring') syncLookQuiet(address) }

  return (
    <>
      <Header onBack={back} />
      <main className="screen">
        <h2 className="lk-h1">{t('look_title')}</h2>

        <ChunkyCard className="card lk-preview">
          <AnimalAvatar choice={getAvatar()} address={walletAddress} size={88} className="lk-preview-av" frame={look.frame} hat={holidayHatOn()}
            fallback={name ? <span className="prof-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span> : null} />
          <div className="lk-preview-txt">
            {name && <span className={`lk-preview-name ${accentClass(accentChoice(level))}`}>{name}</span>}
            <span className="lk-preview-sub">{t('frd_level_rank', { n: level, rank: t(`rank_${rank.id}`) })}</span>
            <span className="lk-preview-intro">{t('look_intro')}</span>
          </div>
          <span className="lk-preview-ring">
            <span className="lk-preview-ring-art" aria-hidden="true">
              {look.ring === 'solid'
                ? <Ring value={0.62} size={56} stroke={8} track="var(--chunk-track)" color="#E8482A" />
                : <StyleRing value={0.62} size={56} style={look.ring} />}
            </span>
            <small>{t('look_ring_prev')}</small>
          </span>
        </ChunkyCard>

        {/* Holiday touches (2.1.12): shown only while the dates are live; the hat and the snow follow this switch. */}
        {holidayDateOn() && (
          <ChunkyCard className="lk-hol-card">
            <div className="brd-sw-row2">
              <span className="v2tile t36 mint" aria-hidden="true"><Icon name="gift" size={20} stroke={2.2} /></span>
              <span className="frd-row-mid"><b>{t('hol_switch')}</b><small>{t('hol_switch_sub')}</small></span>
              <button type="button" role="switch" aria-checked={getHolidayOn()} aria-label={t('hol_switch')}
                className={`switch${getHolidayOn() ? ' on' : ''}`} onClick={() => setHolidayOn(!getHolidayOn())}><i /></button>
            </div>
          </ChunkyCard>
        )}

        <AvatarSection address={walletAddress} />

        {/* Accent: tick the tile the user actually chose (accentChoice), so nothing is ticked until one is picked. */}
        <LookGrid kind="accent" level={level} look={{ ...look, accent: accentChoice(level) }} t={t} onPick={pick} />
        <LookGrid kind="frame" level={level} look={look} t={t} onPick={pick} />
        <LookGrid kind="ring" level={level} look={look} t={t} onPick={pick} />

        <ChunkyCard as="button" type="button" className="lk-gb-row" onClick={() => setGbOpen(true)}>
          <span className="v2tile t36 butter" aria-hidden="true"><Icon name="gift" size={20} stroke={2.3} /></span>
          <span className="frd-row-mid"><b>{t('gb_list_title')}</b><small>{t('gb_list_sub')}</small></span>
          <span className="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
        </ChunkyCard>

        {!isDefaultLook(level) && <ChunkyButton variant="secondary" size={52} className="lk-reset" onClick={() => { resetLook(); syncLookQuiet(address) }}>{t('look_reset')}</ChunkyButton>}
        <p className="frd-note lk-only-note">{t('look_only')}</p>
      </main>
      {gbOpen && <GiftBannerSheet level={level} onClose={() => setGbOpen(false)} />}
    </>
  )
}
