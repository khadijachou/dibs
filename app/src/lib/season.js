// v1.11.1 part 3 "Holiday slide": the date rule for the Home carousel's holiday slide. Display only, no SDK, no chain.
// The slide shows from 11 through 24 December, read in local time (new Date reads the device clock in local time, like
// lib/startBy.js). From 25 December it is gone by date, nothing to remove by hand. The slide's tap opens the holidays
// occasion (lib/occasions.js), whose holidaysDate is non-null for every one of these days, so the two stay in step.
export function holidaySlideOn(now = Date.now()) {
  const d = new Date(now)
  return d.getMonth() === 11 && d.getDate() >= 11 && d.getDate() <= 24 // December = 11
}

// Lab only (Lab > Holiday slide): force the slide on any day by pretending today is 11 December of the current local
// year, so the slide shows and its tap lands on the Holidays bar off-season. Returns that timestamp when dibs.labHoliday
// is set, null otherwise. Reads one localStorage flag (guarded like every dibs.* key); never set in a normal run.
export function labHolidayNow() {
  try {
    if (localStorage.getItem('dibs.labHoliday') !== '1') return null
    return new Date(new Date().getFullYear(), 11, 11).getTime() // 11 December, local midnight, this year
  } catch { return null }
}
