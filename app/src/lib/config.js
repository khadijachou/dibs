// All settings come from Vite env vars (see .env.example). Nothing secret lives here:
// everything in this file ends up in the browser bundle.
const env = import.meta.env || {} // {} under node --test

export const config = {
  defaultValidator: (env.VITE_DEFAULT_VALIDATOR || '').trim(),
  rpcUrl: (env.VITE_NIMIQ_RPC_URL || '').trim(),
  redeemMode: env.VITE_REDEEM_MODE === 'manual' ? 'manual' : 'api',
  apiUrl: (env.VITE_API_URL || '').replace(/\/$/, ''),
  fallbackNimUsd: Number(env.VITE_FALLBACK_NIM_USD || 0.0003),
  // Friends server base URL (part 2). Empty = Friends is off everywhere: no row, no request, no @noble code loaded.
  friendsUrl: (env.VITE_FRIENDS_URL || '').replace(/\/$/, ''),
  // Nimiq validators service (v1.5): the live pool list, read once per session on a first deposit (lib/poolsApi.js).
  validatorsUrl: (env.VITE_VALIDATORS_URL || 'https://validators-api-main.je-cf9.workers.dev').replace(/\/$/, ''),
}

// One-tap deep link that opens Dibs inside Nimiq Pay (production address only). Shared links and the
// outside-Nimiq-Pay screen use it so a friend lands in Nimiq Pay in one tap; a phone without Nimiq Pay is
// offered the App Store and Google Play. Never build it from window.location: it must always point at production.
export const OPEN_IN_NIMIQ_PAY = 'https://nimpay.app/miniapps/open/dibs-sepia.vercel.app'

export const LUNA_PER_NIM = 100_000
export const MIN_NEW_STAKER_NIM = 100

export const toLuna = (nim) => Math.round(Number(nim) * LUNA_PER_NIM)
export const toNim = (luna) => Number(luna) / LUNA_PER_NIM
