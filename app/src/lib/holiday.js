// Holiday touch (2.1.12): the dates that turn the holiday look on, and which Dib line fits the day. Pure and display
// only: nothing here pays NIM, grants XP, reads the chain or touches storage. Everything is decided from the local date
// on the phone (getMonth/getDate, never a UTC timestamp or a ms difference, so it is DST-proof) and turns itself off by
// date with no release. The "Holiday touches" switch (lib/looks.js getHolidayOn) gates the hat and the snow on top of
// these dates; the gift wrap and the banners read the date alone. See ~/dibs/specs/dibs-holiday-touch-spec-2026-12-25.md.

// The hat, the gift wrap and the holiday banners run from 20 December to 6 January inclusive.
export function holidayOn(date) {
  const m = date.getMonth()
  const d = date.getDate()
  return (m === 11 && d >= 20) || (m === 0 && d <= 6)
}

// The snow runs from 20 December to 1 January inclusive (it stops a few days before the hat does).
export function snowOn(date) {
  const m = date.getMonth()
  const d = date.getDate()
  return (m === 11 && d >= 20) || (m === 0 && d === 1)
}

// Dib's holiday line for the day, or null: 'xmas' on 24 to 26 December, 'ny' on 31 December and 1 January.
export function holidayLine(date) {
  const m = date.getMonth()
  const d = date.getDate()
  if (m === 11 && d >= 24 && d <= 26) return 'xmas'
  if ((m === 11 && d === 31) || (m === 0 && d === 1)) return 'ny'
  return null
}
