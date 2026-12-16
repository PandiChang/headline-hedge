# On-chain wiring (MagicBlock VRF, devnet) — status: skeleton, not deployed

VRF-only downgrade path (ER full-stack not yet proven on this toolchain):
base-layer devnet VRF draws headline+move; frontend shows ER read-only info.
No chain activity is claimed until request/callback txs exist.

Official addresses (verified 2026-12-14, see ../../TOOLCHAIN-20261214.md):
- MagicBlock VRF program: `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz`
- Base-layer default queue: `Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh`
- ER default queue (upgrade path): `5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc`

Instructions to wire with anchor-lang + ephemeral-vrf-sdk (`#[vrf]`):
1. `initialize_player` — create PlayerState PDA (score/streak/round).
2. `request_round` — CPI VRF request with callback to `consume_randomness`;
   player cannot pick before the callback lands (no re-roll).
3. `consume_randomness(randomness: [u8; 32])` — VRF-oracle-signed callback;
   store `derive_round(&randomness)` headline idx (public) + move (hidden
   in account until settle; note: account data is readable on-chain, so a
   determined player could peek — acceptable for a free 30s game, and the
   ER upgrade path keeps it in ephemeral state).
4. `settle(pick, leverage)` — `PlayerState::apply_round`, emit event with
   headline/move/points for the results page + explorer evidence.

Core logic (`src/lib.rs`) is dependency-free and unit-tested
(`cargo test`); JS mirror (`web/game.js`) uses identical derivation/settlement.
