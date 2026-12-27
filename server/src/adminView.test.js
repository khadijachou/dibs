// Pure low-data helpers for the /admin dashboard (spec section 4). These are the exact functions injected into the page.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deltaText, funnelPct, medianDaysText, pctParts, retentionCell } from './adminView.js'

test('deltaText: too few to compare, up, down (never red), same, unit and month wording', () => {
  assert.deepEqual(deltaText(2, 2, '', 'week'), { cls: 'low', text: 'Too few to compare' }) // 2+2 < 5
  assert.deepEqual(deltaText(3, 2, '', 'week'), { cls: 'up', text: '+1 vs last week' })
  assert.deepEqual(deltaText(5, 5, '', 'week'), { cls: 'flat', text: 'Same as last week' })
  assert.deepEqual(deltaText(2, 5, '', 'week'), { cls: 'dn', text: '−3 vs last week' }) // minus is U+2212, muted not red
  assert.deepEqual(deltaText(10, 3, 'k', 'week'), { cls: 'up', text: '+7k vs last week' })
  assert.deepEqual(deltaText(6, 2, '', 'month'), { cls: 'up', text: '+4 vs last month' })
  assert.deepEqual(deltaText(undefined, 3, '', 'week'), { cls: 'low', text: 'Too few to compare' })
})

test('pctParts: base under 10 shows a of b, base 10+ shows the percent, a missing value is not collected', () => {
  assert.deepEqual(pctParts(3, 5), { main: '3 of 5', small: 'too few for %' })
  assert.deepEqual(pctParts(23, 34), { main: '68%', small: '23 of 34' })
  assert.deepEqual(pctParts(0, 10), { main: '0%', small: '0 of 10' })
  assert.deepEqual(pctParts(null, 34), { main: '–', small: 'Not collected yet' })
})

test('funnelPct: hidden under 10 in the step before, otherwise the share', () => {
  assert.equal(funnelPct(3, 4), 'n<10')
  assert.equal(funnelPct(61, 99), '62%')
  assert.equal(funnelPct(7, 10), '70%')
  assert.equal(funnelPct(5, undefined), 'n<10')
})

test('medianDaysText: one decimal under 10 days, whole from 10 up, null stays null (a sub-day value never collapses to 0)', () => {
  assert.equal(medianDaysText(0.4), '0.4') // the live bug: this used to Math.round to a bare 0
  assert.equal(medianDaysText(2.5), '2.5')
  assert.equal(medianDaysText(9.94), '9.9')
  assert.equal(medianDaysText(10), '10') // 10 and up -> whole
  assert.equal(medianDaysText(12.6), '13')
  assert.equal(medianDaysText(23), '23')
  assert.equal(medianDaysText(null), null) // too few reached goals -> the page shows "–"
  assert.equal(medianDaysText(undefined), null)
})

test('retentionCell: nobody started, fewer than 5 people, a week not over, and a heat-shaded percent', () => {
  assert.deepEqual(retentionCell(0, null), { cls: 'na', text: '–' }) // no one started -> muted dash, not a hidden count
  assert.deepEqual(retentionCell(0, 0), { cls: 'na', text: '–' }) // still "–" even if a later week has a count of 0
  assert.deepEqual(retentionCell(1, 0), { cls: 'few', text: 'n<5' }) // 1 to 4 people keep n<5
  assert.deepEqual(retentionCell(4, 3), { cls: 'few', text: 'n<5' })
  assert.deepEqual(retentionCell(6, null), { cls: 'na', text: '·' })
  const c = retentionCell(6, 4) // 4 of 6 = 67 %
  assert.equal(c.cls, 'heat')
  assert.equal(c.text, '67%')
  assert.equal(c.shade, '0.52') // 0.12 + 0.67*0.6
})
