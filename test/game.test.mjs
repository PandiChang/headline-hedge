import { test } from "node:test";
import assert from "node:assert";
import { HEADLINES, ROUNDS, deriveRound, settle, createGame, playRound,
         leaderboard, isOver, mulberry32 } from "../web/game.js";

test("deriveRound: move never zero, within ±12, headline valid (10k draws)", () => {
  const rng = mulberry32(42);
  for (let i = 0; i < 10000; i++) {
    const bytes = Uint8Array.from({ length: 32 }, () => Math.floor(rng() * 256));
    const r = deriveRound(bytes);
    assert.notEqual(r.movePct, 0);
    assert.ok(Math.abs(r.movePct) <= 12);
    assert.ok(HEADLINES.includes(r.headline));
  }
  assert.throws(() => deriveRound(new Uint8Array(2)));
});
test("settle math: direction, leverage, streak bonus, validation", () => {
  assert.deepEqual(settle({ pick: "long", leverage: 2, movePct: 5, streak: 0 }),
    { points: 100, raw: 100, streakBonus: 0, won: true, streak: 1 });
  assert.equal(settle({ pick: "short", leverage: 3, movePct: 5, streak: 4 }).points, -150);
  const s = settle({ pick: "short", leverage: 1, movePct: -4, streak: 2 });
  assert.equal(s.points, 40 + 30); // streak 3 -> bonus (3-1)*15
  assert.equal(s.streak, 3);
  assert.throws(() => settle({ pick: "hold", leverage: 1, movePct: 1, streak: 0 }));
  assert.throws(() => settle({ pick: "long", leverage: 5, movePct: 1, streak: 0 }));
  assert.throws(() => settle({ pick: "long", leverage: 1, movePct: 0, streak: 0 }));
});
test("full game: 6 rounds, deterministic with seed, leaderboard sorted", () => {
  const run = () => {
    const g = createGame(mulberry32(7));
    for (let i = 0; i < ROUNDS; i++) playRound(g, i % 2 ? "short" : "long", 2);
    return g;
  };
  const a = run(), b = run();
  assert.equal(a.score, b.score);
  assert.deepEqual(a.history.map(h => h.movePct), b.history.map(h => h.movePct));
  assert.ok(isOver(a));
  assert.throws(() => playRound(a, "long", 1));
  const lb = leaderboard(a);
  assert.equal(lb.length, 6);
  for (let i = 1; i < lb.length; i++) assert.ok(lb[i - 1].score >= lb[i].score);
  assert.equal(a.history.reduce((s, h) => s + h.points, 0), a.score);
});
test("bots settle every round and scores accumulate", () => {
  const g = createGame(mulberry32(99));
  const e = playRound(g, "long", 1);
  assert.equal(e.botResults.length, 5);
  for (const br of e.botResults) assert.equal(br.score, br.points);
});
