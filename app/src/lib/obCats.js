// The categories picked on onboarding screen 2 (Dibs 2.0 part 3b), kept only on this phone (dibs.ob.cats): a JSON
// array of chip ids. Never sent to the server. Used to order the catalogue "All" view so the user's interests show
// first. Pure helpers, so they are easy to test and have no React or DOM beyond localStorage.
const KEY = 'dibs.ob.cats'

// The saved chip ids, or [] when nothing is saved or the value is not a clean array of strings (bad JSON is swallowed).
export function readObCats() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch { return [] }
}

// Save the picks (an array or Set of chip ids); an empty pick removes the key, so nothing lingers.
export function writeObCats(cats) {
  const arr = [...(cats || [])].filter((x) => typeof x === 'string')
  try { arr.length ? localStorage.setItem(KEY, JSON.stringify(arr)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  return arr
}

// Put the brands of the picked chips first, each group kept in its usual order, then every other brand in its usual
// order. No pick (or a bad list): the brands come back untouched. Never mutates the input.
export function orderByPicks(brands, cats) {
  const list = Array.isArray(cats) ? cats.filter((x) => typeof x === 'string') : []
  if (!list.length) return brands
  const set = new Set(list)
  const picked = []
  const rest = []
  for (const b of brands) (set.has(b.chip) ? picked : rest).push(b)
  return [...picked, ...rest]
}
