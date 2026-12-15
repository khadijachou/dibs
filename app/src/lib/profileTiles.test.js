// Dibs 2.0 part 6a: the Profile statistics tiles (screens/profileView.js profileTiles). Pure logic, no JSX.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profileTiles } from '../screens/profileView.js'

const keys = (tiles) => tiles.map((x) => x.key)
const byKey = (tiles, k) => tiles.find((x) => x.key === k)

test('Friends off: four tiles, in order', () => {
  const tiles = profileTiles({ saved: 167000, cards: 2, weeks: 3, earned: 418 })
  assert.deepEqual(keys(tiles), ['saved', 'pool', 'cards', 'weeks'])
})

test('Friends on: Gifts sent always, Gifts received when known', () => {
  const on = profileTiles({ friendsOn: true, giftsIn: 4, giftsOut: 2 })
  assert.deepEqual(keys(on), ['saved', 'pool', 'cards', 'weeks', 'giftsIn', 'giftsOut'])
  const noRecv = profileTiles({ friendsOn: true, giftsIn: null, giftsOut: 2 })
  assert.deepEqual(keys(noRecv), ['saved', 'pool', 'cards', 'weeks', 'giftsOut'])
  // giftsIn 0 is known (not null), so the tile shows.
  const zeroRecv = profileTiles({ friendsOn: true, giftsIn: 0, giftsOut: 0 })
  assert.ok(byKey(zeroRecv, 'giftsIn'))
  assert.equal(byKey(zeroRecv, 'giftsIn').value, 0)
})

test('Pool tile: earned 418 / 0 / null carried through as the value', () => {
  assert.equal(byKey(profileTiles({ earned: 418 }), 'pool').value, 418)
  assert.equal(byKey(profileTiles({ earned: 0 }), 'pool').value, 0)
  assert.equal(byKey(profileTiles({ earned: null }), 'pool').value, null)
  // The Pool value is always drawn in mint, whatever the number.
  assert.equal(byKey(profileTiles({ earned: 418 }), 'pool').valueTone, 'mint')
})

test('Pool tile keeps the paused flag (a pool switch), as on the Rewards page', () => {
  assert.equal(byKey(profileTiles({ earned: 300, paused: true }), 'pool').paused, true)
  assert.equal(byKey(profileTiles({ earned: 300 }), 'pool').paused, false)
})

test('Saved tile: fiat shows only with a rate', () => {
  assert.equal(byKey(profileTiles({ saved: 100, rate: 0.01 }), 'saved').fiat, true)
  assert.equal(byKey(profileTiles({ saved: 100, rate: null }), 'saved').fiat, false)
})

test('Weeks tile: singular label at one week', () => {
  assert.equal(byKey(profileTiles({ weeks: 1 }), 'weeks').labelKey, 'prof_weeks_row_one')
  assert.equal(byKey(profileTiles({ weeks: 2 }), 'weeks').labelKey, 'prof_weeks_row')
  assert.equal(byKey(profileTiles({ weeks: 0 }), 'weeks').labelKey, 'prof_weeks_row')
})

test('tones and icons are the designed ones', () => {
  const t = profileTiles({ friendsOn: true, giftsIn: 1 })
  assert.equal(byKey(t, 'saved').tone, 'coral')
  assert.equal(byKey(t, 'pool').tone, 'mint')
  assert.equal(byKey(t, 'cards').tone, 'butter')
  assert.equal(byKey(t, 'weeks').tone, 'mint')
  assert.equal(byKey(t, 'giftsIn').tone, 'mint')
  assert.equal(byKey(t, 'giftsOut').tone, 'coral')
  assert.equal(byKey(t, 'cards').icon, 'gift')
  assert.equal(byKey(t, 'giftsOut').icon, 'share')
})
