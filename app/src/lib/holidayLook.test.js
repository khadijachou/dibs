// Holiday touch (2.1.12): the hat placement math (lib/avatars.js) and the UI gates (lib/holidayState.js), plus the new
// strings. Pure apart from a device-store shim (like avatarsV201.test). The date windows themselves are in holiday.test.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
}

const { hatStyle, canWearHat, HAT_PLACE, ANIMAL_KEYS } = await import('./avatars.js')
const { holidayHatOn, holidaySnowOn, holidayDateOn, takeHolidayLine, _resetHolidayLine } = await import('./holidayState.js')
const { setHolidayOn } = await import('./looks.js')
const { DICTS } = await import('./i18n.js')

const d = (y, m, day) => new Date(y, m, day, 12)
const XMAS = d(2026, 11, 25) // in the hat and snow windows
const JAN2 = d(2027, 0, 2) // hat window yes, snow window no
const JAN7 = d(2027, 0, 7) // out of every window

beforeEach(() => { mem.clear(); _resetHolidayLine(); delete globalThis.window })

test('hat placement: every animal has one, nimiq and unknown never do', () => {
  // The 15 animals all have a placement; the Nimiq Pay face and any unknown key get none.
  assert.deepEqual([...ANIMAL_KEYS].sort(), Object.keys(HAT_PLACE).sort())
  assert.equal(Object.keys(HAT_PLACE).length, 15)
  assert.equal(canWearHat('nimiq'), false)
  assert.equal(canWearHat('dragon'), false)
  assert.equal(hatStyle('nimiq'), null)
  assert.equal(hatStyle('dragon'), null)
})

test('hatStyle: width from the table, anchor pinned to (50%, y)', () => {
  const s = hatStyle('fox') // fox: w 47.8, y 27.4
  assert.equal(s.width, '47.8%')
  // left = 50 - 0.47 * 47.8 = 27.534; top = 27.4 - 0.86 * (385/600) * 47.8 = 1.022 (both rounded to 3 decimals).
  assert.equal(s.left, '27.534%')
  assert.equal(s.top, '1.022%')
  assert.ok(Math.abs(parseFloat(s.top) - (27.4 - 0.86 * (385 / 600) * 47.8)) < 0.001)
})

test('holidayHatOn: in the window AND the switch on', () => {
  assert.equal(holidayHatOn(XMAS), true) // default switch is on
  assert.equal(holidayHatOn(JAN7), false) // after 6 Jan: off whatever the switch
  setHolidayOn(false)
  assert.equal(holidayHatOn(XMAS), false) // switch off: no hat even in season
  setHolidayOn(true)
  assert.equal(holidayHatOn(XMAS), true)
})

test('holidaySnowOn: its window, the switch, and reduced motion', () => {
  assert.equal(holidaySnowOn(XMAS), true)
  assert.equal(holidaySnowOn(JAN2), false) // snow stops on 2 Jan though the hat stays
  setHolidayOn(false)
  assert.equal(holidaySnowOn(XMAS), false) // switch off: no snow
  setHolidayOn(true)
  globalThis.window = { matchMedia: () => ({ matches: true }) } // prefers-reduced-motion: reduce
  assert.equal(holidaySnowOn(XMAS), false)
})

test('holidayDateOn (wrap + banners): the date alone, the switch does not apply', () => {
  setHolidayOn(false)
  assert.equal(holidayDateOn(XMAS), true) // wrap and banners ignore the switch
  assert.equal(holidayDateOn(JAN7), false)
})

test('takeHolidayLine: the token once per session, then null', () => {
  assert.equal(takeHolidayLine(XMAS), 'xmas')
  assert.equal(takeHolidayLine(XMAS), null) // latched this session
  _resetHolidayLine()
  assert.equal(takeHolidayLine(d(2026, 11, 31)), 'ny')
  _resetHolidayLine()
  assert.equal(takeHolidayLine(JAN7), null) // out of season: nothing to latch
})

test('the new strings exist in en/fr/es with matching placeholders', () => {
  const keys = ['hol_switch', 'hol_switch_sub', 'hol_dib_xmas', 'hol_dib_xmas_noname', 'hol_dib_ny', 'hol_dib_ny_noname', 'gb_christmas', 'gb_newyear']
  for (const lang of ['en', 'fr', 'es']) {
    for (const k of keys) assert.equal(typeof DICTS[lang][k], 'string', `${lang}.${k} missing`)
    // The named Dib lines carry {name}; the _noname and the banner titles never do.
    assert.ok(DICTS[lang].hol_dib_xmas.includes('{name}'))
    assert.ok(DICTS[lang].hol_dib_ny.includes('{name}'))
    assert.ok(!DICTS[lang].hol_dib_xmas_noname.includes('{name}'))
    assert.ok(!DICTS[lang].hol_dib_ny_noname.includes('{name}'))
    assert.ok(!DICTS[lang].gb_christmas.includes('{'))
    assert.ok(!DICTS[lang].gb_newyear.includes('{'))
    // No em dash anywhere. No exclamation mark either, EXCEPT the two holiday banner titles: Aziz decided (2026-12-25)
    // that gb_christmas and gb_newyear are greeting-card wishes, so they take "!" (an exception to the house rule, like
    // "Dibs!"). Those two must end with "!"; every other new key stays "!"-free.
    const BANNER_WISH = new Set(['gb_christmas', 'gb_newyear'])
    for (const k of keys) {
      assert.ok(!DICTS[lang][k].includes('—'), `${lang}.${k} has an em dash`)
      if (BANNER_WISH.has(k)) assert.ok(DICTS[lang][k].endsWith('!'), `${lang}.${k} should end with "!"`)
      else assert.ok(!DICTS[lang][k].includes('!'), `${lang}.${k} has an exclamation mark`)
    }
  }
})
