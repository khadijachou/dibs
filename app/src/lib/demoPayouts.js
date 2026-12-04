// The demo sample payout list (v1.10 "Your rewards"), kept in its own tiny module so lib/mockProvider.js can serve it
// without pulling in lib/payouts.js (which reads nimiq.js). About 40 payouts over 20 days, two a day (00:16 and 12:16
// local, like Garuda), one pool (Garuda). Deterministic given (address, now); nothing is read from or written to a real
// wallet in demo. Returns raw transactions in the getTransactionsByAddress shape, so the demo path runs the exact same
// code as a real wallet.
import { CHECKED } from './pools.js'

export function demoRawTransactions(address, now = Date.now()) {
  const from = CHECKED[0].address // Garuda Pool
  const tag = String(address || '').replace(/\s+/g, '').toLowerCase().slice(4, 12) || 'demo'
  const out = []
  let i = 0
  for (let day = 19; day >= 0; day--) {
    for (const hm of [{ h: 0, m: 16 }, { h: 12, m: 16 }]) {
      const base = new Date(now)
      const at = new Date(base.getFullYear(), base.getMonth(), base.getDate() - day, hm.h, hm.m, 0).getTime()
      if (at > now) continue // never a payout in the future
      i += 1
      const nim = 5 + ((i * 37) % 130) / 10 // 5.0 .. 17.9 NIM, deterministic
      out.push({
        hash: `demo${String(i).padStart(4, '0')}${tag}`,
        from,
        value: Math.round(nim * 1e5), // luna
        timestamp: at, // ms
        blockNumber: 4_200_000 + i * 60,
      })
    }
  }
  return out
}
