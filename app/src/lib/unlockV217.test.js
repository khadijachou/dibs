// Dibs 2.0 part 17 (screens/Unlock.jsx, the three unlock sends restyled): the two new strings exist in all three
// languages, and the step button keeps its exact onClick and disabled expression (frozen money behaviour: the restyle
// only swaps the element, never the guards). This test must pass before and after the restyle.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeT } from './i18n.js'

const T = { en: makeT('en'), fr: makeT('fr'), es: makeT('es') }
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const src = readFileSync(new URL('../screens/Unlock.jsx', import.meta.url), 'utf8')

const NEW_KEYS = ['unl_step_card', 'unl_step_card_sub']

test('the two new part-17 keys are in en, fr and es, same placeholders, no em dash, no "!"', () => {
  for (const k of NEW_KEYS) {
    const en = T.en(k)
    assert.ok(en && en !== k, `en missing ${k}`)
    const p = ph(en)
    for (const l of ['fr', 'es']) {
      const v = T[l](k)
      assert.ok(v && v !== k, `${l} missing ${k}`)
      assert.deepEqual(ph(v), p, `${k} ${l} placeholders`)
    }
    for (const l of ['en', 'fr', 'es']) {
      const v = T[l](k)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
  }
})

// The step button sends the three unlock transactions (run). Its disabled expression and onClick are frozen: the
// restyle wrapped it in a ChunkyButton without touching either. Copied verbatim from the screen.
test('Unlock.jsx keeps the step button exact disabled expression and onClick', () => {
  assert.ok(
    src.includes('disabled={Boolean(busy) || !us || blocked || waiting || refreshing} onClick={run}'),
    'step button: Boolean(busy) || !us || blocked || waiting || refreshing, onClick run',
  )
})

// run() is the only thing that sends a transaction, and its internal guard before Nimiq Pay opens is frozen.
test('Unlock.jsx keeps the run() pre-send guard', () => {
  assert.ok(
    src.includes("if (!step || blocked || busy || waiting || getGoal(address, goal.id)?.status === 'ready') return"),
    'run(): the early-return guard before sendUnlockStep',
  )
  assert.ok(src.includes('sent = await sendUnlockStep(goal, address, step)'), 'run(): still sends through sendUnlockStep')
})
