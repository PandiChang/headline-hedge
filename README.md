# Headline Hedge 📰📈

Solana Blitz v11 entry (MagicBlock, theme: Play the Market). 30 seconds,
6 absurd headlines: each round you see a headline, have 5 seconds to go
long/short at 1x/2x/3x leverage, then the hidden market move (-12%..+12%,
never zero) is revealed. Streaks pay bonus points; five bots trade the same
headlines so a solo demo still has a live leaderboard.

## Why MagicBlock VRF
The headline and move must be unpredictable and un-re-rollable, or the game
is rigged. Each round's randomness comes from MagicBlock VRF on Solana
devnet (request → oracle callback `[u8;32]`), derived with the exact mapping
in `programs/headline-hedge/src/lib.rs` / `web/game.js` (`deriveRound`).
This is the VRF-only build; Ephemeral Rollups are the upgrade path for
zero-fee real-time settlement + commit-back (same program, ER queue).

## Status (2026-12-16, honest)
- ✅ Playable guest-mode demo (`web/index.html`): full 6-round game, bots,
  leaderboard, round log. Randomness simulated locally and labelled as such.
- ✅ Game model + tests (`web/game.js`, `test/game.test.mjs`, 4 tests) and
  Rust core logic + tests (`programs/headline-hedge`, `cargo test`, 3 tests)
  with identical derivation/settlement math.
- ⏳ Not yet: Anchor program deployed to devnet, VRF request/callback txs,
  wallet connect. Wiring plan + official VRF addresses:
  `programs/headline-hedge/ANCHOR.md`. No on-chain activity is claimed yet.

## Run
```bash
node --test test/game.test.mjs                 # model tests
cd programs/headline-hedge && cargo test       # Rust core tests
# demo: serve web/ (ES modules need http) e.g. python3 -m http.server -d web
```

## Layout
- `web/index.html` + `web/game.js` — demo UI + pure game model.
- `test/game.test.mjs` — derivation bounds, settlement, full-game determinism.
- `programs/headline-hedge/` — Rust core logic + VRF wiring notes.
