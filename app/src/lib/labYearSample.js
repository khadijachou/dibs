// Lab-only sample inputs for "Your year with Dibs" (v1.11.1 part 4a), so the recap data can be seen before 26 December
// without a wallet that has a year of history. Reachable only from the Lab (screens/Lab.jsx). The goals and gift tags
// are built through the REAL ledger (lib/goals.js createGoal / addDeposit / moveNim) and lib/gifts.js, not hand-made
// object literals, so the shapes can never drift from a real wallet. Building runs inside a sandbox: localStorage is
// swapped for an in-memory store and the ledger/gift change events are muted, so a Lab build never touches this phone's
// real goals, gifts or badges. The result is plain data (goals array, gift map, earned, badges, now); nothing persists.
import { createGoal, addDeposit, updateGoal, getGoal, listGoals, moveNim } from './goals.js'
import { setGift, markSent, giftOf, giftGoalIds } from './gifts.js'

const ADDR = 'NQ00 LAB'
const p2 = (n) => String(n).padStart(2, '0')
// A local wall-clock ISO for the sample's data year (mo is 0-based), as createGoal / addDeposit would stamp it.
const iso = (y, mo, d, h = 12, mi = 0) => new Date(y, mo, d, h, mi, 0).toISOString()

// The year the recap is about near a given day: the current year from July on, the previous year earlier (so a build on
// any day lands on a full, finished-looking year). The sample's own `now` is 28 December of that year, inside the window.
function dataYear(now) { const d = new Date(now); return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1 }

// Run a builder with localStorage routed to an in-memory store and the dibs change events muted, then restore both.
// The browser forbids reassigning globalThis.localStorage (getter only) and ignores own-property writes on a Storage
// object, so the methods are overridden on Storage.prototype for the SYNCHRONOUS duration of the build (no await inside
// fn, so no other code interleaves). Node (tests) has no Storage.prototype: there the global is a plain object and can
// simply be swapped. The overrides are applied INSIDE the try, so the finally restores Storage.prototype (and the real
// global / window.dispatchEvent) no matter where a build throws. Exported for labYearSample.test.js.
export function sandbox(fn) {
  const ls = globalThis.localStorage
  const store = new Map()
  const map = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
    clear: () => { store.clear() },
  }
  const proto = ls && Object.getPrototypeOf(ls)
  const viaProto = proto && proto !== Object.prototype && typeof proto.getItem === 'function'
  const orig = viaProto ? { getItem: proto.getItem, setItem: proto.setItem, removeItem: proto.removeItem, clear: proto.clear } : ls
  const win = globalThis.window
  const realDispatch = win ? win.dispatchEvent : null
  try {
    if (viaProto) Object.assign(proto, map)
    else { try { globalThis.localStorage = map } catch { /* leave the real one */ } }
    if (win) { try { win.dispatchEvent = () => true } catch { /* keep it */ } }
    return fn()
  } finally {
    if (viaProto) Object.assign(proto, orig)
    else { try { globalThis.localStorage = orig } catch { /* ignore */ } }
    if (win && realDispatch) { try { win.dispatchEvent = realDispatch } catch { /* ignore */ } }
  }
}

// A real goal with the dates / status / payment a recap test needs (the ledger always stamps "now"). deposits = [{ nim, at }].
function mkGoal({ item, brand = null, targetNim, createdAt, status, payment, deposits = [] }) {
  const g = createGoal(ADDR, { item, targetNim, deadline: iso(new Date(createdAt).getFullYear() + 1, 5, 1), brand })
  for (const d of deposits) addDeposit(ADDR, g.id, { nim: d.nim, tx: 'labtx' })
  const built = getGoal(ADDR, g.id).deposits.map((dep, i) => ({ ...dep, at: deposits[i].at }))
  const patch = { deposits: built, createdAt }
  if (status) patch.status = status
  if (payment) patch.payment = payment
  return updateGoal(ADDR, g.id, patch)
}

const brandOf = (key, name) => ({ key, name, logo: null })
const STEAM = { id: 'steam-20', name: 'Steam gift card', detail: '20 USD', usd: 22.48, faceValue: '20' }
const NETFLIX = { id: 'netflix-1m', name: 'Netflix', detail: '1 Month', usd: 15, faceValue: null }
const APPLE = { id: 'apple-50', name: 'Apple gift card', detail: '50 USD', usd: 50, faceValue: '50' }
const PS = { id: 'playstation-25', name: 'PlayStation Store', detail: '25 USD', usd: 25, faceValue: '25' }

// A full year: four goals, two cards bought, one of them sent as a gift to Sami, six badges, 38.4 NIM earned.
function fullYear(now) {
  const Y = dataYear(now)
  return sandbox(() => {
    mkGoal({ item: NETFLIX, brand: brandOf('netflix', 'Netflix'), targetNim: 12000, createdAt: iso(Y, 2, 10),
      deposits: [{ nim: 3000, at: iso(Y, 2, 12) }, { nim: 2500, at: iso(Y, 4, 3) }, { nim: 2000, at: iso(Y, 6, 20) }] })
    mkGoal({ item: STEAM, brand: brandOf('steam', 'Steam'), targetNim: 6000, createdAt: iso(Y, 3, 1),
      status: 'redeemed', payment: { hash: 'labhash1', orderId: 'LAB-1', at: iso(Y, 5, 15, 16) },
      deposits: [{ nim: 4000, at: iso(Y, 3, 4) }, { nim: 2000, at: iso(Y, 4, 25) }] })
    mkGoal({ item: APPLE, brand: brandOf('apple', 'Apple'), targetNim: 8000, createdAt: iso(Y, 6, 1),
      status: 'redeemed', payment: { hash: 'labhash2', orderId: 'LAB-2', at: iso(Y, 8, 20, 11) },
      deposits: [{ nim: 5000, at: iso(Y, 6, 10) }, { nim: 3000, at: iso(Y, 7, 8) }] })
    mkGoal({ item: PS, brand: brandOf('playstation', 'PlayStation'), targetNim: 10000, createdAt: iso(Y, 9, 5),
      deposits: [{ nim: 2200, at: iso(Y, 9, 9) }, { nim: 1800, at: iso(Y, 10, 14) }] })

    // Mark the Steam card sent as a gift to Sami (a direct gift: not tied to a wish).
    const steam = listGoals(ADDR).find((g) => g.brandKey === 'steam')
    setGift(steam.id, { friendId: 'f-sami', name: 'Sami', brandKey: 'steam', state: 'claimed', direct: true })
    markSent(steam.id)

    const goals = JSON.parse(JSON.stringify(listGoals(ADDR)))
    const gifts = Object.fromEntries(giftGoalIds().map((id) => [id, giftOf(id)]))
    const badges = ['first', 'planted', 'growing', 'halfway', 'dibs', 'sprout'] // six earned
    return { goals, gifts, earned: 38.4, badges, now: iso(Y, 11, 28) }
  })
}

// A thin year: one goal about three weeks old, one deposit, nothing earned yet, no badges.
function thinYear(now) {
  const Y = dataYear(now)
  return sandbox(() => {
    mkGoal({ item: STEAM, brand: brandOf('steam', 'Steam'), targetNim: 10000, createdAt: iso(Y, 11, 7),
      deposits: [{ nim: 1200, at: iso(Y, 11, 9) }] })
    const goals = JSON.parse(JSON.stringify(listGoals(ADDR)))
    return { goals, gifts: {}, earned: null, badges: [], now: iso(Y, 11, 28) }
  })
}

// The two samples, each { id, label, inputs } where inputs are the yearRecap() arguments. The Lab runs yearRecap(inputs)
// and shows the JSON; part 4b will render the real recap from the same inputs.
export function labYearSamples(now) {
  return [
    { id: 'full-year', label: 'Full year (4 goals, 2 cards, a gift to Sami, 6 badges, 38.4 NIM)', inputs: fullYear(now) },
    { id: 'thin-year', label: 'Thin year (1 goal, three weeks, nothing earned, no badges)', inputs: thinYear(now) },
  ]
}
