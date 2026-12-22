// Faster startup (2.1.3): the one pure rule for when Home may drop its faded state and enable money actions.
// No storage, no network, no React, so `npm test` runs it. See App.jsx start() for the live sequence.
//
// Home is "fresh" only once the chain data it needs is in: the wallet address and the free balance (the Add NIM E2/E3
// gate). Goal amounts come from the ledger (already in). The catalogue, prices, friends, stats and every other Render
// server load in the background and NEVER gate this: a sleeping server can no longer keep Home faded or Add NIM off.
export function chainReady({ address, balance } = {}) {
  return Boolean(address) && typeof balance === 'number' && Number.isFinite(balance) && balance >= 0
}
