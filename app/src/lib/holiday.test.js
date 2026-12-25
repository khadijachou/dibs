// Holiday dates (lib/holiday.js): the hat/wrap/banner window (20 Dec-6 Jan), the snow window (20 Dec-1 Jan) and Dib's
// line for the day (xmas 24-26 Dec, ny 31 Dec + 1 Jan). Pure and local-date based, so the tests cross the year change
// and sit on a DST boundary to prove the month/day reading does not drift. Month is 0-based (11 = December, 0 = January).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { holidayOn, snowOn, holidayLine } from './holiday.js'

// A local-time date at noon, so no test sits on a midnight that a timezone could push across a day.
const d = (y, m0, day) => new Date(y, m0, day, 12, 0, 0)

test('holidayOn: the 20 Dec to 6 Jan window, inclusive both ends', () => {
  assert.equal(holidayOn(d(2026, 11, 19)), false) // 19 Dec: off
  assert.equal(holidayOn(d(2026, 11, 20)), true) // 20 Dec: on
  assert.equal(holidayOn(d(2026, 11, 25)), true) // Christmas
  assert.equal(holidayOn(d(2026, 11, 31)), true) // New Year's Eve
  assert.equal(holidayOn(d(2027, 0, 1)), true) // 1 Jan (next year): on
  assert.equal(holidayOn(d(2027, 0, 6)), true) // 6 Jan: on
  assert.equal(holidayOn(d(2027, 0, 7)), false) // 7 Jan: off
  assert.equal(holidayOn(d(2027, 5, 15)), false) // mid-June: off
})

test('snowOn: the 20 Dec to 1 Jan window, stops before the hat does', () => {
  assert.equal(snowOn(d(2026, 11, 19)), false) // 19 Dec: off
  assert.equal(snowOn(d(2026, 11, 20)), true) // 20 Dec: on
  assert.equal(snowOn(d(2026, 11, 31)), true) // 31 Dec: on
  assert.equal(snowOn(d(2027, 0, 1)), true) // 1 Jan: on
  assert.equal(snowOn(d(2027, 0, 2)), false) // 2 Jan: off (but the hat is still on)
  assert.equal(holidayOn(d(2027, 0, 2)), true)
})

test('holidayLine: xmas on 24-26 Dec, ny on 31 Dec and 1 Jan, else null', () => {
  assert.equal(holidayLine(d(2026, 11, 23)), null)
  assert.equal(holidayLine(d(2026, 11, 24)), 'xmas')
  assert.equal(holidayLine(d(2026, 11, 25)), 'xmas')
  assert.equal(holidayLine(d(2026, 11, 26)), 'xmas')
  assert.equal(holidayLine(d(2026, 11, 27)), null) // between the two lines
  assert.equal(holidayLine(d(2026, 11, 30)), null)
  assert.equal(holidayLine(d(2026, 11, 31)), 'ny')
  assert.equal(holidayLine(d(2027, 0, 1)), 'ny')
  assert.equal(holidayLine(d(2027, 0, 2)), null)
})

// DST boundary: in most of Europe/North America the clocks do not move in December or January, but these dates sit on
// (or next to) real DST changes elsewhere; the local getMonth/getDate reading must not drift across them.
test('DST boundaries do not shift the date reading', () => {
  // US/EU "fall back" is late October / early November: nowhere near the holiday window, but prove it reads as off.
  assert.equal(holidayOn(d(2026, 9, 25)), false) // 25 Oct
  assert.equal(snowOn(d(2026, 9, 25)), false)
  // Southern-hemisphere DST changes land in the holiday window (e.g. early January); a noon local date still reads right.
  assert.equal(holidayOn(d(2027, 0, 3, 12)), true)
  assert.equal(holidayLine(d(2027, 0, 1, 12)), 'ny')
})

// A whole-year sweep: exactly the 18 days of the holiday window are "on", and exactly the 5 holiday-line days map.
test('a year sweep: the windows cover the right number of days', () => {
  let holCount = 0
  let snowCount = 0
  let xmas = 0
  let ny = 0
  for (let m = 0; m < 12; m++) {
    for (let day = 1; day <= 31; day++) {
      const dt = new Date(2026, m, day, 12)
      if (dt.getMonth() !== m) continue // skip rolled-over invalid dates (e.g. 31 Feb)
      if (holidayOn(dt)) holCount++
      if (snowOn(dt)) snowCount++
      const line = holidayLine(dt)
      if (line === 'xmas') xmas++
      if (line === 'ny') ny++
    }
  }
  // 20-31 Dec (12 days) + 1-6 Jan (6 days). Within a single calendar year 2026 the Jan days are 1-6, the Dec days 20-31.
  assert.equal(holCount, 18)
  // 20-31 Dec (12) + 1 Jan (1) = 13.
  assert.equal(snowCount, 13)
  assert.equal(xmas, 3) // 24, 25, 26 Dec
  assert.equal(ny, 2) // 31 Dec, 1 Jan
})
