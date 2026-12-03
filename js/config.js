// Per-game switches. The "Zero" game flips ZERO to true and uses its own storage keys.
export const ZERO = true;
export const PFX = 'gczero';
export const GAME_NAME = 'Grand Command: Zero';
export const Z = {
  recK: 2.4,        // price of 1 division in days of national income
  costK: 0.2,       // government running costs, share of normal (tiny start)
  growMul: 1,       // no extra growth boost; also no hard cap
  upK: 3,
  shipK: 3, wingK: 4, mslK: 4,
  startPP: 40,
  startBuilders: 2,
  maxBuilders: 5,
  dayMs: 60 * 60 * 1000,          // 1 real hour = 1 game day
  catchupMs: 48 * 3600 * 1000,    // at most 48 real hours of world sim when you return
};
