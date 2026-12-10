// "Your year with Dibs" share image, the pure parts (lib/poster.js draws them on a canvas). The image holds only
// numbers, logos and the wordmark: no address, no code, no name (not even a friend's). So the data it is built from is
// the numbers of a yearRecap() result plus brand colours and logo paths resolved from lib/brands.js by brandKey. A
// friend's name (recap.giftsSent) and any goal name never reach here.
import { BRANDS } from './brands.js'

const GRAD_FALLBACK = ['#3a3744', '#1b1a20']

// The bought cards as small gift-card tiles for the share image: brand colours, the logo path when the brand ships one,
// and a one-letter fallback. From brandKey only.
export function yearCardTiles(recap, max = 6) {
  return (recap?.cards || []).slice(0, max).map((c) => {
    const b = BRANDS.find((x) => x.key === c.brandKey)
    const [from, to] = b?.color || GRAD_FALLBACK
    return { from, to, logo: b?.logo || null, letter: String(b?.name || c.brandKey || '?')[0].toUpperCase() }
  })
}

// The numbers the share image draws: the year, NIM saved, how many cards, the best run, and the pool total (null when
// unknown). No name, address or code.
export function yearPosterStats(recap) {
  return {
    year: recap?.year ?? null,
    saved: recap?.saved ?? 0,
    cardCount: recap?.cards?.length ?? 0,
    runWeeks: recap?.runWeeks ?? 0,
    pool: recap?.pool ?? null,
  }
}
