// Lab-only, in-memory sample for the real History / Home / Goal screens (v1.10 part 3), so the reward rows, the Home
// line and the goal line can be seen with the "Three weeks" sample without a wallet that has earned anything. Set by
// the Lab before it renders a real screen, cleared when it leaves. Never touches storage or the chain, and is null in
// every normal run, so a real or demo wallet is unaffected.
//   bundle: { log, earned, goals, goalId }
let bundle = null
export const setLabSample = (b) => { bundle = b }
export const labSample = () => bundle
