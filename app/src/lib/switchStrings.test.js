// Switch pool (v1.9): the approved string set (1 Dec). Every key exists in en, fr and es with the same {placeholders},
// no em dash and no "!" (except "Dibs!"). The three build-only keys with no approved match are allowed too.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DICTS } from './i18n.js'

const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

// The approved table, with their placeholders.
const APPROVED = {
  sw_change: [], sw_current: [], sw_pick: [], sw_move_to: ['pool'],
  sw_exp_lead: [], sw_exp_1: [], sw_exp_1b: ['pool'], sw_exp_2: [], sw_exp_2b: [], sw_exp_3: [], sw_exp_3b: [], sw_exp_4: [], sw_exp_4b: [], sw_exp_when: ['time'],
  sw_go: [], sw_go_sub: [], sw_not_now: [],
  sw_moving: ['pool'], sw_moving_sub: ['time'], sw_status: [],
  sw_pause_add: ['pool', 'time'], sw_pause_unlock: ['pool', 'time'], sw_pause_other: ['pool', 'time'], sw_pause_ready: ['pool'], sw_pause_recover: [],
  sw_ready: [], sw_ready_sub: ['pool'], sw_finish: ['pool'], sw_stay: ['pool'], sw_no_rush: [],
  sw_done: ['pool'], sw_stayed: ['pool'],
  sw_blocked_title: [], sw_blocked: ['item', 'time'], sw_blocked_open: [], sw_blocked_outside: ['time'],
  sw_not_yet: [], sw_checking: [], sw_gone: ['pool'],
  sw_recover: [], sw_recover_sub: [], sw_recover_wait: ['time'], sw_pool_line: ['fee', 'n'], sw_pool_line_one: ['fee'],
}
// Build-only keys kept because the approved table had no match (closest wording).
const KEPT = { sw_pick_title: [], sw_start_title: [], sw_start_failed: [] }

test('every approved sw_* key is present in en, fr and es with its exact placeholders', () => {
  for (const [k, want] of Object.entries(APPROVED)) {
    for (const l of ['en', 'fr', 'es']) {
      const v = DICTS[l][k]
      assert.ok(v && typeof v === 'string', `${l} missing ${k}`)
      assert.deepEqual(ph(v), [...want].sort(), `${k} ${l} placeholders`)
      assert.ok(!v.includes('—'), `${k} ${l} em dash`)
      assert.ok(!v.replace(/Dibs!/g, '').includes('!'), `${k} ${l} "!"`)
    }
    // fr and es must be translated (not the English fallback via ...en).
    assert.notEqual(DICTS.fr[k], DICTS.en[k], `${k} fr untranslated`)
    assert.notEqual(DICTS.es[k], DICTS.en[k], `${k} es untranslated`)
  }
})

test('the three kept build-only keys exist in all three languages', () => {
  for (const k of Object.keys(KEPT)) for (const l of ['en', 'fr', 'es']) assert.ok(DICTS[l][k], `${l} missing ${k}`)
})

test('the retired build keys are gone (no stale sw_start_r*, sw_moving_title, sw_ready_title, sw_recover_use...)', () => {
  for (const k of ['sw_start_r1_t', 'sw_moving_title', 'sw_moving_line', 'sw_moving_row', 'sw_ready_title', 'sw_ready_line', 'sw_ready_norush', 'sw_ready_go', 'sw_recover_use', 'sw_recover_pick', 'sw_blocked_line', 'sw_pick_none', 'sw_pick_move', 'sw_moving_status']) {
    assert.equal(DICTS.en[k], undefined, `stale key still present: ${k}`)
  }
})
