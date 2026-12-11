// A goal's card version (USA, Europe, UK, Nigeria), its face currency and its works-with line.
// Goals keep them from the item at creation and on a card change; goals made before card versions (11 Nov) have
// none and read them from their item (all of those were USA cards, except Netflix Europe, whose item says Europe).
import { findItem } from './catalog.js'
import { regionForCurrency } from './currency.js'

const FROM_CURRENCY = { USD: 'USA', EUR: 'Europe', GBP: 'UK', NGN: 'Nigeria' }
const currencyOfDetail = (detail) => /\s([A-Z]{3})$/.exec(String(detail || '').trim())?.[1] || null

export function goalVersion(goal) {
  const item = goal ? findItem(goal.itemId) : null
  const currency = goal?.currency || item?.currency || currencyOfDetail(goal?.itemDetail) || 'USD'
  return {
    region: goal?.region || item?.region || FROM_CURRENCY[currency] || 'USA',
    currency,
    worksWith: goal?.worksWith || item?.worksWith || null,
  }
}

// The version fields a goal stores from its item (createGoal, cardChangePatch).
export const versionOf = (item) => ({ region: item?.region || 'USA', currency: item?.currency || currencyOfDetail(item?.detail) || null, worksWith: item?.worksWith || null })

// The version the brand sheet opens on. Pure (the component feeds it storage): lib/brands.js defaultRegion made
// explicit, plus the Change card case. versions: the brand's regions ([{ key, currency }], brand.regions). accounts:
// the saved accounts (dibs.prefs: { [brandKey]: versionKey }). currency: the chosen currency (lib/currency.js).
//   - Today's logic (no goal, so any catalogue open): the saved account for this brand, else the currency's version,
//     else USA, else the brand's first version.
//   - Change card, same brand as the goal: the goal's version (its region, else its currency), else today's logic,
//     so a goal on, say, Amazon UK never opens on Amazon USA by surprise, even with no UK account saved.
//   - Change card, another brand: the goal's region if this brand sells it, else today's logic.
//   - A goal made before card versions (no region): today's logic, unchanged.
export function startVersion({ brand, versions = [], goal = null, accounts = {}, currency = 'auto' }) {
  const keyOf = (k) => (k ? versions.find((v) => v.key === k)?.key || null : null)
  const today = () => keyOf(accounts?.[brand?.key]) || keyOf(regionForCurrency(currency)) || keyOf('USA') || versions[0]?.key || null
  const region = goal?.region
  if (!region) return today() // no goal, or a goal from before card versions
  if (goal.brandKey && goal.brandKey === brand?.key) {
    const byCurrency = goal.currency ? versions.find((v) => v.currency === goal.currency)?.key || null : null
    return keyOf(region) || byCurrency || today()
  }
  return keyOf(region) || today() // another brand: the goal's region if sold here, else today's logic
}
