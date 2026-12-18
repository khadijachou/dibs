// Dibs 2.0.1 (animal avatars): the three places the user picks their avatar. The name-step row (onboarding), the
// "Your avatar" sheet (from Profile) and the My look > Avatar section. Display and local choice only: a pick is saved
// with the other look settings (lib/avatars.js setAvatar); nothing here pays NIM, grants XP or calls the server.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet, Icon } from './ui.jsx'
import { ChunkyButton } from './chunky.jsx'
import { AvatarTile } from './Avatar.jsx'
import { AVATARS, getAvatar, setAvatar, randomAnimal } from '../lib/avatars.js'
import { LOOK_EVENT } from '../lib/looks.js'

// Move the radio selection with the arrow keys. cols is the grid width (1 = a single row, so only Left/Right move).
// Wraps at the ends; Up/Down step by a whole row. Returns the next index for the given key, or null to ignore it.
function arrowIndex(key, i, total, cols) {
  if (key === 'ArrowRight' || key === 'ArrowDown' && cols === 1) return (i + 1) % total
  if (key === 'ArrowLeft' || key === 'ArrowUp' && cols === 1) return (i - 1 + total) % total
  if (cols > 1 && key === 'ArrowDown') return Math.min(i + cols, total - 1)
  if (cols > 1 && key === 'ArrowUp') return Math.max(i - cols, 0)
  return null
}

// A radiogroup of avatar tiles. Shared by the name step (row), the sheet grid and the My look grid. `cols` sets the
// arrow-key geometry (1 for the single row). `named` adds the animal name under each tile (My look only). The selected
// tile is the only one in the tab order (roving tabindex), as a radiogroup should be.
function AvatarRadios({ value, onPick, address, cols, named, size, className, tileClass, t }) {
  const refs = useRef([])
  const onKey = (e, i) => {
    const next = arrowIndex(e.key, i, AVATARS.length, cols)
    if (next == null) return
    e.preventDefault()
    onPick(AVATARS[next].key)
    refs.current[next]?.focus()
  }
  return (
    <div className={className} role="radiogroup" aria-label={t('look_avatar_title')}>
      {AVATARS.map((a, i) => {
        const on = value === a.key
        return (
          <button key={a.key} type="button" role="radio" aria-checked={on} aria-label={t(`avatar_${a.key}`)}
            ref={(el) => { refs.current[i] = el }} tabIndex={on ? 0 : -1}
            className={`${tileClass}${on ? ' on' : ''}`} onClick={() => onPick(a.key)} onKeyDown={(e) => onKey(e, i)}>
            <AvatarTile choice={a.key} address={address} size={size} />
            {on && <span className="av-check" aria-hidden="true">✓</span>}
            {named && <span className="av-pick-name">{t(`avatar_${a.key}`)}</span>}
          </button>
        )
      })}
    </div>
  )
}

// The name-step row (onboarding screen 4): the label, then a horizontal scroll row of the 16 tiles. The parent owns the
// choice (so the name field's small avatar can show it) and saves it when the name is confirmed.
export function AvatarRow({ value, onPick, address }) {
  const { t } = useApp()
  return (
    <div className="av-row-wrap">
      <span className="av-row-label">{t('look_pick')}</span>
      <AvatarRadios value={value} onPick={onPick} address={address} cols={1} size={52}
        className="av-row" tileClass="av-rtile" t={t} />
    </div>
  )
}

// My look > Avatar: the 16 tiles with names, each pick saved at once (like the other look choices). The preview card at
// the top of My look re-renders from the look event.
export function AvatarSection({ address }) {
  const { t } = useApp()
  const [value, setValue] = useState(() => getAvatar())
  useEffect(() => {
    const on = () => setValue(getAvatar())
    window.addEventListener(LOOK_EVENT, on)
    return () => window.removeEventListener(LOOK_EVENT, on)
  }, [])
  const pick = (key) => { setAvatar(key); setValue(key) }
  return (
    <section className="card lk-card av-section">
      <div className="lk-card-head">
        <span className="v2tile t30 coral" aria-hidden="true"><Icon name="users" size={17} stroke={2.3} /></span>
        <h3>{t('look_avatar')}</h3>
      </div>
      <AvatarRadios value={value} onPick={pick} address={address} cols={4} named size={56}
        className="av-mygrid" tileClass="av-mtile" t={t} />
    </section>
  )
}

// The "Your avatar" sheet (from Profile). Its own draft choice: Save writes it (setAvatar) and closes; closing without
// Save changes nothing. Surprise me picks a random animal, never the current one and never Nimiq Pay.
export function AvatarSheet({ address, onClose }) {
  const { t } = useApp()
  const [sel, setSel] = useState(() => getAvatar())
  const narrow = useNarrow()
  const save = () => { setAvatar(sel); onClose() }
  const surprise = () => setSel(randomAnimal(sel))
  return (
    <Sheet label={t('look_avatar_title')} onClose={onClose}>
      <div className="av-sheet-head">
        <h3 className="av-sheet-title">{t('look_avatar_title')}</h3>
        <button type="button" className="av-surprise" onClick={surprise}>
          <Icon name="sparkle" size={15} stroke={2.2} />{t('look_surprise')}
        </button>
      </div>
      <div className="av-sheet-hero">
        <AvatarTile choice={sel} address={address} size={narrow ? 60 : 84} shape="round" className="av-sheet-hero-av" />
        <div className="av-sheet-hero-tx">
          <b className="av-sheet-name">{t(`avatar_${sel}`)}</b>
          <p className="av-sheet-story">{t(`avatar_${sel}_story`)}</p>
        </div>
      </div>
      <AvatarRadios value={sel} onPick={setSel} address={address} cols={4} size={narrow ? 56 : 62}
        className="av-grid" tileClass="av-gtile" t={t} />
      <p className="av-note">{t('look_avatar_note')}</p>
      <p className="av-soon"><Icon name="sparkle" size={12} stroke={2.2} />{t('look_avatar_soon')}</p>
      <div className="av-save-bar">
        <ChunkyButton variant="primary" size={56} onClick={save}>{t('pref_save_cta')}</ChunkyButton>
      </div>
    </Sheet>
  )
}

// True on a narrow phone (under 380 px): the sheet's top-block avatar shrinks from 84 to 60 px.
function useNarrow() {
  const [narrow, setNarrow] = useState(() => { try { return window.innerWidth < 380 } catch { return false } })
  useEffect(() => {
    const on = () => { try { setNarrow(window.innerWidth < 380) } catch { /* no window */ } }
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return narrow
}
