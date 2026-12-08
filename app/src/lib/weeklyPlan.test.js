import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weekDots, weeksLeftFact, paceTone, isComplete, isCatchUp } from './weeklyPlan.js'

test('weekDots: states, current flag and connectors from planOf numbers', () => {
  // 10-week plan, 4 weeks covered, currently in week 5 (weekIdx 4).
  const d = weekDots({ totalWeeks: 10, weeksDone: 4, weekIdx: 4 })
  assert.equal(d.length, 10)
  assert.deepEqual(d.slice(0, 4).map((x) => x.state), ['covered', 'covered', 'covered', 'covered'])
  assert.equal(d[4].state, 'current') // week 5, not covered yet
  assert.equal(d[4].current, true)
  assert.deepEqual(d.slice(5, 9).map((x) => x.state), ['plain', 'plain', 'plain', 'plain'])
  assert.equal(d[9].state, 'last') // the final week, not covered, butter outline
  // Connectors: covered only between covered weeks (3 connectors for 4 covered dots).
  assert.deepEqual(d.map((x) => x.connectorAfter), [true, true, true, false, false, false, false, false, false, false])
  assert.equal(d.filter((x) => x.current).length, 1)
})

test('weekDots: 0 covered in week 1 — current ring on week 1, last stays last', () => {
  const d = weekDots({ totalWeeks: 6, weeksDone: 0, weekIdx: 0 })
  assert.equal(d[0].state, 'current')
  assert.equal(d[5].state, 'last')
  assert.deepEqual(d.slice(1, 5).map((x) => x.state), ['plain', 'plain', 'plain', 'plain'])
  assert.ok(d.every((x) => !x.connectorAfter))
})

test('weekDots: all covered (100%) — every dot covered, no current, all connectors on', () => {
  const d = weekDots({ totalWeeks: 5, weeksDone: 5, weekIdx: 4 })
  assert.ok(d.every((x) => x.state === 'covered'))
  assert.ok(d.every((x, i) => (i < 4 ? x.connectorAfter : !x.connectorAfter)))
})

test('weekDots: a passed uncovered week is plain, never a cross or red (one big deposit still ticks earlier weeks)', () => {
  // In week 4 (weekIdx 3) but only 1 week covered: weeks 2 and 3 passed and uncovered -> plain, not "missed".
  const d = weekDots({ totalWeeks: 8, weeksDone: 1, weekIdx: 3 })
  assert.equal(d[0].state, 'covered')
  assert.equal(d[1].state, 'plain')
  assert.equal(d[2].state, 'plain')
  assert.equal(d[3].state, 'current') // the current week gets the coral ring
  assert.equal(d[7].state, 'last')
})

test('weekDots: current week already covered (ahead) — no current ring, last still outlined', () => {
  const d = weekDots({ totalWeeks: 6, weeksDone: 3, weekIdx: 2 })
  // week 3 (index 2) is covered though it is the current week: covered wins, no coral ring.
  assert.equal(d[2].state, 'covered')
  assert.equal(d[2].current, true) // still flagged current (its number is bold) even though covered
  assert.equal(d[5].state, 'last')
})

test('weeksLeftFact = weeks left until the date (planOf.weeksLeft), the same count the catch-up sentence uses', () => {
  const emptyDots = (p) => p.totalWeeks - p.weeksDone
  // On track: week 5 of 10, 4 covered, 6 weeks to the date -> 6 (here it equals the empty dots).
  const onTrack = { totalWeeks: 10, weeksDone: 4, weeksLeft: 6 }
  assert.equal(weeksLeftFact(onTrack), 6)
  assert.equal(emptyDots(onTrack), 6)
  // Ahead: 5 weeks covered but 8 weeks still on the calendar -> 8, and the dots (5 empty) differ.
  const ahead = { totalWeeks: 10, weeksDone: 5, weeksLeft: 8 }
  assert.equal(weeksLeftFact(ahead), 8)
  assert.notEqual(weeksLeftFact(ahead), emptyDots(ahead)) // 8 vs 5
  // 3 weeks to catch up (wp-02): week 5 of 10, 1 covered, date 6 weeks away -> 6, not the 9 empty dots.
  const behind = { totalWeeks: 10, weeksDone: 1, weeksLeft: 6 }
  assert.equal(weeksLeftFact(behind), 6)
  assert.equal(emptyDots(behind), 9)
  assert.notEqual(weeksLeftFact(behind), emptyDots(behind)) // 6 vs 9
  // Last week: one week left on the calendar -> "1 week".
  assert.equal(weeksLeftFact({ totalWeeks: 10, weeksDone: 9, weeksLeft: 1 }), 1)
  // 0 or less (100 % or past the date): the fact hides.
  assert.equal(weeksLeftFact({ weeksLeft: 0 }), null)
  assert.equal(weeksLeftFact({ weeksLeft: -2 }), null)
})

test('paceTone: never red — mint for on track/ahead/done, butter for behind/late', () => {
  assert.equal(paceTone('onTrack'), 'mint')
  assert.equal(paceTone('ahead'), 'mint')
  assert.equal(paceTone('done'), 'mint')
  assert.equal(paceTone('behind'), 'butter')
  assert.equal(paceTone('late'), 'butter')
})

test('isComplete and isCatchUp', () => {
  assert.equal(isComplete('done'), true)
  assert.equal(isComplete('onTrack'), false)
  assert.equal(isCatchUp('behind'), true)
  assert.equal(isCatchUp('late'), true)
  assert.equal(isCatchUp('ahead'), false)
  assert.equal(isCatchUp('onTrack'), false)
})
