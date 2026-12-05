// Share your rewards (v1.10.2): the sheet with the rewards image, the Share button and the privacy note. The image is
// drawn by lib/poster.js (the total and the curve only, fixed dark colours in both themes, never a name, address, goal,
// logo, rate or fiat value); sharing routes through App's shareRewards, which uses the same confirm step as a badge and
// counts toward Spread the word but grants no XP of its own.
import { useEffect, useState } from 'react'
import { useApp } from '../App.jsx'
import { Sheet } from './ui.jsx'
import { drawRewardsPoster } from '../lib/poster.js'

export default function ShareRewards({ earned, since, pool, points, onClose }) {
  const { t, lang, shareRewards } = useApp()
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    let obj = null
    drawRewardsPoster({ earned, since, pool, points, t, lang })
      .then((blob) => { if (live) { obj = URL.createObjectURL(blob); setUrl(obj) } })
      .catch(() => { /* the share still works without the preview */ })
    return () => { live = false; if (obj) URL.revokeObjectURL(obj) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const doShare = async () => {
    if (busy) return
    setBusy(true)
    try { await shareRewards({ earned, since, pool, points }) } finally { setBusy(false); onClose() }
  }

  return (
    <Sheet title={t('po_share_title')} onClose={onClose}>
      <div className="sm-img">{url ? <img src={url} alt="" /> : <div className="sm-ph" aria-hidden="true" />}</div>
      <button type="button" className="btn" disabled={busy} onClick={doShare}>{t('po_share_go')}</button>
      <p className="small sm-note">{t('po_share_note')}</p>
    </Sheet>
  )
}
