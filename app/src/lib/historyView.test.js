// History screen helpers (screens/historyView.js): the day total and the row time.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayDeposits, fmtTime, foldHistoryRewards, UNLOCK_TITLE } from '../screens/historyView.js'
import { makeT } from './i18n.js'

test('the day total sums deposits only', () => {
  const day = [
    { type: 'deposit', nim: 120 }, { type: 'deposit', nim: 30.5 }, { type: 'move', nim: 500 },
    { type: 'unlock', nim: 900 }, { type: 'purchase', nim: 900 }, { type: 'withdraw', nim: 40 }, { type: 'change' },
  ]
  assert.equal(dayDeposits(day), 150.5)
  assert.equal(dayDeposits([{ type: 'move', nim: 5 }]), 0)
})

test('the row time: en 11:12 PM, fr 23 h 12, es 23:12, joined by no-break spaces', () => {
  const NB = '\u00A0' // no-break space, so a time never splits across two lines
  const at = new Date(2026, 10, 13, 23, 12).toISOString()
  assert.equal(fmtTime(at, 'en'), `11:12${NB}PM`)
  assert.equal(fmtTime(at, 'fr'), `23${NB}h${NB}12`)
  assert.equal(fmtTime(at, 'es'), '23:12')
  assert.equal(fmtTime(new Date(2026, 10, 13, 9, 5).toISOString(), 'fr'), `9${NB}h${NB}05`)
  // no plain space in a time: nothing can break "PM" or "h 12" onto the next line
  assert.ok(!/ /.test(fmtTime(at, 'en')), 'en has no plain space')
  assert.ok(!/ /.test(fmtTime(at, 'fr')), 'fr has no plain space')
})

test('foldHistoryRewards: reward rows show on action days, today and yesterday; the rest fold into one gap row', () => {
  const days = [
    { key: 'D7', hasAction: true, rewardNim: 10 }, // today: shown, reward
    { key: 'D6', hasAction: false, rewardNim: 5 }, // yesterday: shown, reward
    { key: 'D5', hasAction: false, rewardNim: 3 }, // reward only -> folds
    { key: 'D4', hasAction: false, rewardNim: 4 }, // reward only -> folds (same gap)
    { key: 'D3', hasAction: true, rewardNim: 0 }, // action, no reward: shown, no reward row
    { key: 'D2', hasAction: false, rewardNim: 2 }, // reward only -> folds (new gap)
    { key: 'D1', hasAction: true, rewardNim: 6 }, // action + reward: shown, reward
  ]
  const out = foldHistoryRewards(days, { today: 'D7', yesterday: 'D6' })
  assert.deepEqual(out, [
    { type: 'day', key: 'D7', reward: true },
    { type: 'day', key: 'D6', reward: true },
    { type: 'gap', n: 2, nim: 7 },
    { type: 'day', key: 'D3', reward: false },
    { type: 'gap', n: 1, nim: 2 },
    { type: 'day', key: 'D1', reward: true },
  ])
})

test('foldHistoryRewards: a reward under 0.01 never shows and never folds', () => {
  const out = foldHistoryRewards([{ key: 'A', hasAction: true, rewardNim: 0.005 }, { key: 'B', hasAction: false, rewardNim: 0.004 }], { today: 'A', yesterday: 'Z' })
  assert.deepEqual(out, [{ type: 'day', key: 'A', reward: false }])
})

test('every unlock step has a short title in en, fr and es', () => {
  for (const l of ['en', 'fr', 'es']) {
    const t = makeT(l)
    for (const k of Object.values(UNLOCK_TITLE)) assert.ok(t(k) && t(k) !== k, `${l} ${k}`)
  }
})
