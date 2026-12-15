// Shrink a one-line figure so it fits its box, from `max` down to `min` px (it never wraps mid-number). The year recap
// headline amounts (screens/YearRecap.jsx) can be seven digits and still have to fit at 320 px. DOM only, no React
// state: it sets the node's font-size directly and re-measures on every layout and once the display font has loaded.
// Kept in a .js lib (not the .jsx screen) so the screen itself never sets a text size inline.
import { useLayoutEffect } from 'react'

function fitOnce(el, max, min) {
  if (!el || typeof el.scrollWidth !== 'number') return
  let s = max
  el.style.fontSize = `${s}px`
  while (el.scrollWidth > el.clientWidth && s > min) { s -= 1; el.style.fontSize = `${s}px` }
}

export function useFitAmount(ref, max = 44, min = 34) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    fitOnce(el, max, min)
    try { document.fonts?.ready?.then?.(() => fitOnce(el, max, min)) } catch { /* no font API: the one-pass fit stands */ }
  })
}
