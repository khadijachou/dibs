// A small index of the records that currently hold sealed gift boxes, so the 30-day TTL (gifts.js BOX_TTL_MS) is really
// enforced and not only the next time a record happens to be read (the lazy path in boxFor / ownerBox stays as a second
// net). The index is ONE set of record keys (fr:claim:<owner>:<brand> and fr:dgift:<id>). The store has no KEYS/SCAN,
// no hashes and no sorted sets, so a set of keys is the structure; the authoritative deliveredAt lives on each record
// (a resend updates it), and the sweep reads the record to decide expiry. The index holds record keys only: never a
// ciphertext, a name, a code or any user content.
import { boxesExpired } from './gifts.js'

export const BOX_INDEX_KEY = 'fr:giftbox:idx'
export const SWEEP_MAX = 500 // bounded: at most a few hundred records a run; the rest come up on the next run

// Called when boxes are stored (delivery, in gifts.js / directGifts.js). Idempotent (a resend re-adds the same key).
export const indexBox = (store, key) => store.sadd(BOX_INDEX_KEY, key)
// Called when the boxes of a record are deleted (opened, expired, wish removed, unfriended, record/user deleted).
export const unindexBox = (store, key) => store.srem(BOX_INDEX_KEY, key)

// Delete the boxes of every indexed record whose 30 days are up, exactly as the lazy path does (drop rec.boxes, keep the
// record and its history), then drop the index entry. Also drops entries whose record is gone or already holds no boxes
// (self-healing after a lazy deletion). Idempotent, bounded, and never throws to the caller. Returns { checked, dropped }.
export async function sweepExpiredBoxes(store, { now = Date.now() } = {}) {
  let checked = 0
  let dropped = 0
  try {
    const keys = (await store.smembers(BOX_INDEX_KEY)).slice(0, SWEEP_MAX)
    for (const key of keys) {
      checked += 1
      try {
        const rec = await store.get(key)
        if (!rec || rec.boxes === undefined) { await store.srem(BOX_INDEX_KEY, key); continue } // already gone
        if (boxesExpired(rec, now)) {
          delete rec.boxes
          await store.set(key, rec)
          await store.srem(BOX_INDEX_KEY, key)
          dropped += 1
        }
      } catch { /* one unreadable record never stops the run */ }
    }
  } catch { /* the index itself could not be read: skip this run, try again next time */ }
  return { checked, dropped }
}
