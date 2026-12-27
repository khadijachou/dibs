import { useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Icon, Sheet } from './ui.jsx'
import { ChunkyButton, ChunkyCard } from './chunky.jsx'
import { SINGLE_COUNTRY, brandGrad, brandRegion } from '../lib/brands.js'
import { getPref, readPrefs } from '../lib/prefs.js'
import { getCurrency } from '../lib/currency.js'
import { startVersion } from '../lib/version.js'
import { copyText } from '../lib/clipboard.js'
import { HELP_EMAIL } from './LegalText.jsx'
import { detailText, itemLabel } from '../lib/itemName.js'
import { fmtNim } from '../lib/format.js'
import { valueNim } from '../screens/planView.js'
import { listGoals } from '../lib/goals.js'
import { covers, countedInWallet, needsWarning } from '../lib/instant.js'
import { useCatalogReady } from '../lib/useCatalog.js'
import { OCCASIONS } from '../lib/occasions.js'
import { NotifyRow } from './NotifyRow.jsx'
import { productKey } from '../lib/watch.js'

// A white lightning bolt for the Get it now button (decorative; the button text carries the words).
const BoltGlyph = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d="M13 2L4.5 13.5H11l-1 8.5L19.5 10H13z" /></svg>
)

// v2.1 "Get it now": the "this NIM counts toward a goal" sheet (spec section 3). Opens after the Card sheet, so its
// portal stacks on top. Keep it for {goal} closes and buys nothing; Use it anyway continues to Redeem in instant mode.
function GetItNowWarning({ goalName, nim, lang, t, onKeep, onUse }) {
  return (
    <Sheet label={t('gin_warn_title', { goal: goalName })} onClose={onKeep}>
      <div className="gin-warn">
        <span className="gin-warn-ic" aria-hidden="true">!</span>
        <h3 className="gin-warn-title">{t('gin_warn_title', { goal: goalName })}</h3>
        <p className="gin-warn-body">{t('gin_warn_body', { goal: goalName, nim: fmtNim(nim, lang) })}</p>
        <div className="gin-warn-acts">
          <ChunkyButton size={56} onClick={onKeep}>{t('gin_warn_keep', { goal: goalName })}</ChunkyButton>
          <ChunkyButton variant="secondary" size={56} onClick={onUse}>{t('gin_warn_use')}</ChunkyButton>
        </div>
      </div>
    </Sheet>
  )
}

// Brand sheet (catalogue tiles, Home "Call dibs on something else"): the card as a big gift card, what it is, the
// Region card and the Card values card, then how the shop delivers it.
// v1.1.8: the value is picked here. Each value shows its NIM, exactly the plan target (screens/planView.js valueNim:
// lib/readyState.js targetUsdOf, then lib/price.js usdToNim). The first value is selected; a region chip resets it.
// onPick(regionKey, itemId): the sticky "Call dibs on {brand}" button (Plan opens on that value); without it, Close is
// the only action.
// Versions (USA, Europe, UK, Nigeria): with more than one, the Region card shows chips; a chip only changes what is
// shown: the version is saved when the user calls dibs (lib/prefs.js), or in More > Your accounts. The globe (every
// brand) opens a sheet with the help email.
// v1.6.0: a Germany or France version reads "Germany only" with a muted "Not valid in other EU countries"; an in-store
// card (delivers: 'instore') adds a butter "In store only: {store} stores. Not online." and its how line says where to
// show the code.
// pref: Your accounts' version step (card face, Region card; no values, no delivery line, as before). onSave(versionKey)
// saves it; onRemove (a brand already saved) removes it.
export default function BrandSheet({ brand, onClose, onPick, pref = false, onSave, onRemove, changeGoal = null, occasion = null, onInstant = null, initialRegion = null }) {
  const { t, lang, toast, prices, balance, address } = useApp()
  const { loaded } = useCatalogReady() // Get it now needs the real catalogue item; hide it until the catalogue lands
  const regions = brand.regions || []
  // The version the sheet opens on: today's logic (saved account, then currency, then USA), except in a Change card
  // flow (changeGoal set), where it opens on the goal's own card version so, say, an Amazon UK goal never opens on
  // Amazon USA. A chip still lets the user switch, exactly as before.
  // initialRegion (a Back in stock banner tap opens the sheet on that region): used when it is one of the brand's
  // regions, else today's logic (saved account, then currency, then USA).
  const [regionKey, setRegionKey] = useState(() => (initialRegion && regions.some((r) => r.key === initialRegion) ? initialRegion : startVersion({ brand, versions: regions, goal: changeGoal, accounts: readPrefs(), currency: getCurrency() })))
  const [valueId, setValueId] = useState(null) // null = the first value of the region
  const [missing, setMissing] = useState(false)
  // v2.1 "Get it now": for a gift/birthday occasion, "When is it?" is asked here (the date picker starts tomorrow).
  // Today (default) swaps the bar to lead with the instant buy. The warning sheet, when a buy would use goal NIM.
  const [when, setWhen] = useState('today')
  const [warn, setWarn] = useState(null) // { goalName, nim } while the "counts toward a goal" sheet is open
  const saved = getPref(brand.key)
  const version = brandRegion(brand, regionKey)
  // This region is sold out at the shop (every value out of stock): values greyed and unpickable, Call dibs disabled,
  // Get it now hidden, a Notify row offered. Picking an in-stock region makes everything normal again.
  const so = Boolean(version?.soldOut)
  const items = version?.items || brand.items || []
  const picked = items.find((it) => it.id === valueId) || items[0] || null
  const pickRegion = (key) => { setRegionKey(key); setValueId(null) }
  const lo = items[0]
  const hi = items[items.length - 1]
  const range = !lo ? '' : items.length > 1
    ? t('bs_range', { lo: detailText(t, lo, { short: true }), hi: detailText(t, hi, { short: true }) })
    : detailText(t, lo, { short: true })
  const estimated = items.some((it) => it.live === false)
  const valuesTitle = t(items.length > 1 ? 'bs_values_title' : 'bs_value_title')
  const single = SINGLE_COUNTRY.includes(version?.key)
  const instore = brand.delivers === 'instore'
  // The Region row value: the chosen version (multi-region brands update it live as a chip is tapped); a single-country
  // card reads "X only"; no version at all shows a dash.
  const regionLabel = !version ? '-' : single ? t('region_only', { region: t(`region_${version.key}`) }) : t(`region_${version.key}`)
  // v2.1 "Get it now": the picked value in NIM, whether the wallet covers it now, and the "today" swap for occasions.
  // Re-evaluated every render, so a value or region chip updates it. Never in preferences mode or without an instant
  // route (onInstant). The occasion row shows only for a gift or birthday, and only when covered.
  const pickedNim = picked && prices ? valueNim(picked, prices.nimUsd) : null
  const canInstant = loaded && !pref && Boolean(onInstant) && !so && covers(balance, pickedNim)
  const occInstant = canInstant && (occasion === 'gift' || occasion === 'birthday') && OCCASIONS.includes(occasion)
  const today = occInstant && when === 'today'
  const valueLabel = picked ? detailText(t, picked, { short: true }) : ''
  const startInstant = () => {
    if (!picked) return
    const warnOn = needsWarning(listGoals(address), balance, pickedNim)
    if (warnOn) {
      const { goal, nim } = countedInWallet(listGoals(address), balance)
      setWarn({ goalName: itemLabel(t, goal), nim })
      return
    }
    onInstant(version?.key || null, picked.id)
  }
  const goInstant = () => { setWarn(null); onInstant(version?.key || null, picked.id) }
  // "Call dibs on {brand}" (coral by default; the quiet secondary under Get it now when "Today" is on).
  const CallDibs = ({ secondary = false }) => (
    <ChunkyButton size={64} variant={secondary ? 'secondary' : 'primary'} className={`bs2-cta${secondary ? ' bs2-cta-sec' : ''}`} onClick={() => onPick(version?.key || null, picked?.id || null)}>
      {t('cat_cta', { brand: brand.name })}{picked && <small>{t('bs_cta_sub', { value: detailText(t, picked, { short: true }) })}</small>}
    </ChunkyButton>
  )
  // The Get it now button, option B (mint card, bolt circle, Instant pill); as the coral primary when "Today" is on.
  const GetItNow = ({ primary = false }) => (
    <ChunkyButton size={64} variant={primary ? 'primary' : 'secondary'} className={`gin-cta${primary ? ' gin-cta-today' : ''}`} onClick={startInstant}>
      <span className="gin-cta-1"><span className="gin-bolt" aria-hidden="true"><BoltGlyph /></span>{t('gin_cta', { value: valueLabel })}</span>
      <small className="gin-cta-2">{t('gin_cta_sub', { nim: fmtNim(pickedNim, lang) })}</small>
      {!primary && <span className="gin-instant" aria-hidden="true">{t('gin_instant')}</span>}
    </ChunkyButton>
  )
  return (
    <Sheet label={brand.name} onClose={onClose}>
      <div className="bs-card" style={{ background: brandGrad(brand.key) }}>
        <i className="gift-sheen" aria-hidden="true" />
        <div className="bs-card-top">
          <BrandLogo brand={brand} />
          <span className="bs-card-kind">{t('bs_gift')}</span>
        </div>
        <div className="bs-card-bot">
          <b>{brand.name}</b>
          {range && <span>{range}</span>}
        </div>
      </div>
      {brand.about && <p className="bs-lead">{t(brand.about)}</p>}
      <ChunkyCard className="bs2-region">
        <div className="bs2-region-row">
          <span className="bs2-region-tile" aria-hidden="true"><Icon name="globe" size={22} stroke={2} /></span>
          <div className="bs2-region-tx">
            <span className="bs2-lab">{t('about_region')}</span>
            <b className="bs2-region-val">{regionLabel}</b>
          </div>
          <button type="button" className="bs2-help" aria-label={t('region_missing_link')} onClick={() => setMissing(true)}>?</button>
        </div>
        {single && <p className="bs2-note">{t('region_not_eu')}</p>}
        {instore && <p className="bs2-note instore">{t('instore_only', { store: brand.store || brand.name })}</p>}
        {regions.length > 1 && (
          <div className="bs2-choices" role="group" aria-label={t('about_region')}>
            {regions.map((r) => (
              <button type="button" key={r.key} className={`bs2-choice${r.key === version?.key ? ' on' : ''}`} aria-pressed={r.key === version?.key} onClick={() => pickRegion(r.key)}>
                <b>{t(`region_${r.key}`)}</b>
              </button>
            ))}
          </div>
        )}
      </ChunkyCard>
      {!pref && items.length > 0 && (
        <ChunkyCard className="bs2-vals">
          <div className="bs2-vals-head">
            <span className="bs2-vals-h">{valuesTitle}</span>
            {brand.delivers && <span className="bs-deliv">{t('about_delivered')} <b>{t(`delivers_${brand.delivers}`)}</b></span>}
          </div>
          <div className="bs2-choices grid" role="group" aria-label={valuesTitle}>
            {items.map((it) => {
              const nim = prices ? valueNim(it, prices.nimUsd) : null
              const on = it.id === picked?.id
              const label = detailText(t, it, { short: true })
              return (
                <button type="button" key={it.id} className={`bs2-choice${on && !so ? ' on' : ''}${so ? ' so' : ''}${label.length > 7 ? ' long' : ''}`} aria-pressed={on && !so} disabled={so} onClick={() => setValueId(it.id)}>
                  <b>{label}</b>
                  {nim != null && <small>{t('bs_nim', { nim: fmtNim(nim, lang) })}</small>}
                </button>
              )
            })}
          </div>
          {so && <p className="so-line">{t('so_line')}</p>}
          {!so && estimated && (
            <button type="button" className="bs-est" onClick={() => toast(t('price_checkout_info'))}>
              <i aria-hidden="true">i</i>{t('price_chip')}
            </button>
          )}
        </ChunkyCard>
      )}
      {/* Notify me when it's back: toggles the phone-only watch list (lib/watch.js). Above the delivery line. */}
      {!pref && so && version && (
        <NotifyRow product={productKey(brand.key, version.key)} label={`${brand.name} (${t(`region_${version.key}`)})`} />
      )}
      {!pref && brand.delivers && (
        <p className="bs-how">
          <i className="bs-how-ic" aria-hidden="true"><Icon name="check" size={15} stroke={3} /></i>
          <span>{instore ? t('instore_how', { store: brand.store || brand.name }) : t(brand.delivers === 'link' ? 'bs_how_link2' : `bs_how_${brand.delivers}`)}</span>
        </p>
      )}
      {/* v2.1: with the wallet covering the card, a muted "only wallet NIM" note (kept in the body so the bar stays
          short on 320 px), and for a gift/birthday the "When is it?" card that swaps the bar to lead with Get it now. */}
      {canInstant && (
        <p className="gin-note">
          <i className="gin-note-ic" aria-hidden="true"><Icon name="wallet" size={16} stroke={2} /></i>
          <span>{t('gin_note')}</span>
        </p>
      )}
      {occInstant && (
        <ChunkyCard className="gin-when">
          <span className="gin-when-lab">{t('gin_when')}</span>
          <div className="gin-when-seg" role="group" aria-label={t('gin_when')}>
            <button type="button" className={`gin-seg${when === 'today' ? ' on' : ''}`} aria-pressed={when === 'today'} onClick={() => setWhen('today')}>{t('gin_today')}</button>
            <button type="button" className={`gin-seg${when === 'later' ? ' on' : ''}`} aria-pressed={when === 'later'} onClick={() => setWhen('later')}>{t('gin_later')}</button>
          </div>
        </ChunkyCard>
      )}
      {pref ? (
        <div className="bs-acts">
          <ChunkyButton size={64} className="bs2-cta" disabled={!version} onClick={() => onSave?.(version.key)}>
            {t(saved ? 'pref_save_cta' : 'pref_add_cta')}<small>{t('pref_cta_sub', { brand: brand.name, version: version ? t(`region_${version.key}`) : '' })}</small>
          </ChunkyButton>
          <ChunkyButton variant="secondary" onClick={onClose}>{t('manage_cancel')}</ChunkyButton>
          {saved && onRemove && <button type="button" className="btn-text-danger" onClick={onRemove}>{t('pref_remove')}</button>}
        </div>
      ) : canInstant ? (
        <div className="bs-acts bs-acts-gin">
          {today ? (
            <>
              <GetItNow primary />
              {onPick && <CallDibs secondary />}
            </>
          ) : (
            <>
              {onPick && <CallDibs />}
              <GetItNow />
            </>
          )}
          <button type="button" className="gin-close" onClick={onClose}>{t('ob_close')}</button>
        </div>
      ) : (
      <div className="bs-acts">
        {onPick && (
          <ChunkyButton size={64} className="bs2-cta" disabled={so} onClick={() => onPick(version?.key || null, picked?.id || null)}>
            {t('cat_cta', { brand: brand.name })}{picked && !so && <small>{t('bs_cta_sub', { value: detailText(t, picked, { short: true }) })}</small>}
          </ChunkyButton>
        )}
        <ChunkyButton variant="secondary" onClick={onClose}>{t('ob_close')}</ChunkyButton>
      </div>
      )}
      {missing && <RegionMissingSheet onClose={() => setMissing(false)} />}
      {warn && <GetItNowWarning goalName={warn.goalName} nim={warn.nim} lang={lang} t={t} onKeep={() => setWarn(null)} onUse={goInstant} />}
    </Sheet>
  )
}

// "Your region isn't here?": the help email (copied on tap, like Need help). As a sheet (brand sheet link) or a card
// (Your accounts).
export function RegionMissing({ card = false }) {
  const { t, toast } = useApp()
  const copyEmail = async () => { if (await copyText(HELP_EMAIL)) toast(t('help_copied')) }
  const body = (
    <>
      <p className={card ? undefined : 'small'}>{t('region_missing_body')}</p>
      <button type="button" className="help-email" aria-label={t('help_email')} onClick={copyEmail}>{HELP_EMAIL}</button>
    </>
  )
  return card ? <section className="help-card region-card"><h3>{t('region_missing_title')}</h3>{body}</section> : body
}

export function RegionMissingSheet({ onClose }) {
  const { t } = useApp()
  return (
    <Sheet title={t('region_missing_title')} onClose={onClose}>
      <div className="region-card"><RegionMissing /></div>
      <button type="button" className="btn ghost" onClick={onClose}>{t('ob_close')}</button>
    </Sheet>
  )
}
