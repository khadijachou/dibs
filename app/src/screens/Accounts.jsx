import { useState } from 'react'
import { useApp } from '../App.jsx'
import { BrandLogo, Header, Icon } from '../components/ui.jsx'
import { ChunkyButton, ChunkyCard, DibSays } from '../components/chunky.jsx'
import { Dib } from '../components/Dib.jsx'
import { BRANDS, catalogBrands, filterBrands, prefBrands, worksText } from '../lib/brands.js'
import { readPrefs, removePref, setPref } from '../lib/prefs.js'
import { copyText } from '../lib/clipboard.js'
import { HELP_EMAIL } from '../components/LegalText.jsx'
import BrandSheet from '../components/BrandSheet.jsx'
import { BrandChips, BrandSearch } from './Catalog.jsx'

// A saved brand, from the live catalogue (logo, versions, works-with lines), else from the static list.
const brandFor = (key, brands) => brands.find((b) => b.key === key) || BRANDS.find((b) => b.key === key) || { key, name: key }

// "Your region isn't here?" (Dibs 2.0 part 20): a chunky card, a butter info tile beside the title, the contact email
// as a chip on the track fill. Same text, same email and same copy-on-tap as the shared RegionMissing (components
// /BrandSheet.jsx), kept here so the card matches the reading-pages style. Display only.
function RegionMissingCard() {
  const { t, toast } = useApp()
  const copyEmail = async () => { if (await copyText(HELP_EMAIL)) toast(t('help_copied')) }
  return (
    <ChunkyCard className="rd-region">
      <div className="rd-region-head">
        <span className="rd-tile butter" aria-hidden="true"><Icon name="info" size={20} stroke={2.4} /></span>
        <h3>{t('region_missing_title')}</h3>
      </div>
      <p>{t('region_missing_body')}</p>
      <button type="button" className="rd-region-email" aria-label={t('help_email')} onClick={copyEmail}>{HELP_EMAIL}</button>
    </ChunkyCard>
  )
}

// More > Your accounts: the card version saved for each brand (lib/prefs.js). Change opens the version step.
// Dibs 2.0 part 20: no accounts shows a waving Dib with his line; with accounts, the subtitle and one chunky card
// per account. Display only: the Change and Add handlers are unchanged.
export default function Accounts() {
  const { t, go, back, canGoBack } = useApp()
  const [prefs, setPrefs] = useState(readPrefs)
  const [edit, setEdit] = useState(null) // brand key whose version step is open
  const brands = catalogBrands()
  const order = (k) => { const i = brands.findIndex((b) => b.key === k); return i < 0 ? 99 : i }
  const rows = Object.entries(prefs).sort(([a], [b]) => order(a) - order(b)).map(([key, version]) => {
    const brand = brandFor(key, brands)
    const works = brand.regions?.find((r) => r.key === version)?.worksWith || null
    return { key, version, brand, works }
  })
  const editBrand = edit ? brands.find((b) => b.key === edit) : null
  const close = () => { setEdit(null); setPrefs(readPrefs()) }
  return (
    <>
      <Header onBack={canGoBack ? back : undefined} />
      <main className="screen">
        <h2 className="title rd-title">{t('accounts_title')}</h2>
        {rows.length === 0 ? (
          <DibSays className="rd-acc-dib" size={84} art={<Dib pose="wave" size={84} />}
            text={<><b>{t('acc_dib_lead')}</b> {t('acc_dib')}</>} />
        ) : (
          <>
            <p className="sub" style={{ marginTop: 6 }}>{t('accounts_lead')}</p>
            <div className="rd-acc-list">
              {rows.map((r) => (
                <ChunkyCard className="rd-acc" key={r.key}>
                  <span className="rd-acc-logo" aria-hidden="true"><BrandLogo brand={r.brand} /></span>
                  <div className="rd-acc-main">
                    <div className="rd-acc-top">
                      <span className="rd-acc-np"><b>{r.brand.name}</b><span className="rd-acc-pill">{t(`region_${r.version}`)}</span></span>
                      {r.brand.regions?.length > 0 && <button type="button" className="rd-acc-change" onClick={() => setEdit(r.key)}>{t('accounts_change')}</button>}
                    </div>
                    {r.works && <small>{worksText(t, r.works)}</small>}
                  </div>
                </ChunkyCard>
              ))}
            </div>
          </>
        )}
        <ChunkyButton variant="primary" size={56} className="rd-acc-add" onClick={() => go('prefAdd')}>{t('accounts_add')}</ChunkyButton>
        <RegionMissingCard />
      </main>
      {editBrand && (
        <BrandSheet brand={editBrand} pref onClose={close}
          onSave={(v) => { setPref(editBrand.key, v); close() }}
          onRemove={() => { removePref(editBrand.key); close() }} />
      )}
    </>
  )
}

// Your accounts > Add a preference: brands sold in more than one version, with the catalogue's search and chips.
export function AddPreference() {
  const { t, back, canGoBack } = useApp()
  const [prefs, setPrefs] = useState(readPrefs)
  const [q, setQ] = useState('')
  const [chip, setChip] = useState('all')
  const [open, setOpen] = useState(null)
  const list = prefBrands(catalogBrands(), prefs)
  const listBrands = list.map((r) => r.brand)
  const shownKeys = new Set(filterBrands(listBrands, { q, chip }).map((b) => b.key))
  const shown = list.filter((r) => shownKeys.has(r.brand.key))
  const openBrand = open ? listBrands.find((b) => b.key === open) : null
  const close = () => { setOpen(null); setPrefs(readPrefs()) }
  return (
    <>
      <Header onBack={canGoBack ? back : undefined} />
      <main className="screen">
        <div>
          <h2 className="title pref2-title">{t('pref_add_title')}</h2>
          <p className="sub" style={{ marginTop: 6 }}>{t('pref_add_lead')}</p>
        </div>
        <div className="pref2-search"><BrandSearch brands={listBrands} q={q} onQ={setQ} /></div>
        <BrandChips brands={listBrands} chip={chip} onChip={setChip} />
        {shown.length === 0 ? (
          <ChunkyCard className="frd2-note pref2-none"><p>{t('cat_none', { q: q.trim() })}</p></ChunkyCard>
        ) : (
          <ChunkyCard className="pref2-list">
            {shown.map((r) => (
              <button type="button" className="pref2-row" key={r.brand.key} aria-haspopup="dialog" onClick={() => setOpen(r.brand.key)}>
                <BrandLogo brand={r.brand} className="pref2-logo" />
                <span className="pref2-mid">
                  <b>{r.brand.name}</b>
                  <small>{r.versions.map((v) => t(`region_${v}`)).join(' · ')}</small>
                </span>
                <span className={`pref2-add${r.saved ? ' saved' : ''}`} aria-hidden="true">{r.saved ? <Icon name="check" size={18} stroke={2.6} /> : '+'}</span>
              </button>
            ))}
          </ChunkyCard>
        )}
        <p className="small">{t('pref_add_foot')}</p>
      </main>
      {openBrand && (
        <BrandSheet brand={openBrand} pref onClose={close}
          onSave={(v) => { setPref(openBrand.key, v); setOpen(null); back() }}
          onRemove={() => { removePref(openBrand.key); close() }} />
      )}
    </>
  )
}
