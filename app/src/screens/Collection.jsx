// Your collection (Dibs 2.0.2, route 'collection', back to Profile): a stamp for every brand, worked out on the phone
// from the goal ledger, the recorded badges and the live catalogue (lib/collection.js). Display only: it reads nothing
// from the chain or the server and sends nothing. A summary, the Full Set card, then one section per category with its
// set-badge strip and a grid of stamps. Tapping a stamp routes: got -> that brand's cards in History, saving -> its
// goal, not yet -> the brand's Card sheet.
import { useApp } from '../App.jsx'
import { Header, Icon } from '../components/ui.jsx'
import { ChunkyCard, ProgressTrack } from '../components/chunky.jsx'
import { Medal } from '../components/Badge.jsx'
import Stamp from '../components/Stamp.jsx'
import { buildCollection, SET_CATEGORIES } from '../lib/collection.js'
import { CHIP_ICONS, catalogBrands } from '../lib/brands.js'
import { listGoals } from '../lib/goals.js'
import { getBadges } from '../lib/badges.js'

export default function Collection() {
  const { t, address, go } = useApp()
  const data = buildCollection({ goals: listGoals(address), catalog: catalogBrands(), badges: getBadges() })
  const pct = data.total > 0 ? Math.round((data.got / data.total) * 100) : 0
  // The Full Set line lists the five set-badge categories by the app's own category names, joined for this language.
  const setNames = SET_CATEGORIES.map((c) => t(`chip_${c}`))
  const fullsetList = setNames.length > 1 ? `${setNames.slice(0, -1).join(', ')} ${t('coll_and')} ${setNames.at(-1)}` : setNames[0]

  // Where a stamp tap goes, by its state.
  const openStamp = (s) => {
    if (s.state === 'got') go('history', { focus: 'cards', brand: s.key })
    else if (s.state === 'saving' && s.goalId) go('goal', { goalId: s.goalId })
    else go('catalog', { openBrand: s.key })
  }

  return (
    <>
      <Header />
      <main className="screen coll-page">
        <h2 className="title coll-h1">{t('coll_title')}</h2>

        <ChunkyCard className="coll-sum">
          <div className="coll-sum-num"><b>{data.got}</b><span>{t('coll_count', { got: data.got, total: data.total })}</span></div>
          <ProgressTrack className="coll-sum-track" percent={pct} color="#15896A" />
          <ul className="coll-legend">
            <li><i className="coll-leg-dot d-got" aria-hidden="true" />{t('coll_got')}</li>
            <li><i className="coll-leg-dot d-saving" aria-hidden="true" />{t('coll_saving')}</li>
            <li><i className="coll-leg-dot d-not" aria-hidden="true" />{t('coll_not')}</li>
          </ul>
        </ChunkyCard>

        <ChunkyCard className="coll-fullset">
          <Medal id="fullset" earned={data.fullSet.earned} size={48} />
          <div className="coll-fullset-tx">
            <b>{t('badge_fullset')}</b>
            <p>{t('coll_fullset_line', { list: fullsetList })}</p>
            <ProgressTrack className="coll-fullset-track" percent={Math.round((data.fullSet.n / data.fullSet.of) * 100)} color="#15896A"
              label={`${data.fullSet.n} / ${data.fullSet.of}`} />
          </div>
        </ChunkyCard>

        {data.categories.map((c) => (
          <section className="coll-cat" key={c.chip}>
            <div className="coll-cat-head">
              <span className="coll-cat-ic" aria-hidden="true"><Icon name={CHIP_ICONS[c.chip]} size={18} stroke={2.3} /></span>
              <h3 className="coll-cat-name">{t(`chip_${c.chip}`)}</h3>
              <span className="coll-cat-count">{c.got} / {c.total}</span>
            </div>
            {c.setBadge && (
              <div className={`coll-set-strip${c.setBadge.earned ? ' earned' : ''}`}>
                <Medal id={c.setBadge.id} earned={c.setBadge.earned} size={34} />
                <p>{c.setBadge.earned
                  ? t('coll_set_done', { badge: t(`badge_${c.setBadge.id}`), category: t(`chip_${c.chip}`) })
                  : t('coll_set_todo', { badge: t(`badge_${c.setBadge.id}`), category: t(`chip_${c.chip}`) })}</p>
              </div>
            )}
            <div className="coll-grid">
              {c.brands.map((s) => <Stamp key={s.key} stamp={s} size={64} page onClick={() => openStamp(s)} />)}
            </div>
          </section>
        ))}
      </main>
    </>
  )
}
