// Headline Hedge — pure game model (no DOM, no network).
// Randomness source is injected: in guest/demo mode it is a local PRNG and is
// labelled as simulated; the on-chain build replaces it with MagicBlock VRF
// (request -> callback [u8;32]) so the headline move cannot be predicted or
// re-rolled by the player. See programs/headline-hedge and README.
export const HEADLINES = [
  "Moon Milk Tea Co. announces surprise dividend",
  "CEO of CatCoin caught napping through earnings call",
  "City approves flying-scooter lane, scooter stocks twitch",
  "Viral dance challenge accidentally boosts sneaker sales",
  "Old lighthouse converted into meme museum",
  "Robot barista wins regional latte art title",
  "Pigeon union demands rooftop rent freeze",
  "Grandma's pickle startup gets acquisition offer",
  "Subway busker signs stadium tour deal",
  "Weather app predicts sunshine, umbrella futures wobble",
  "Library extends hours, coffee futures perk up",
  "Tiny island declares itself a data haven",
];
export const ROUNDS = 6;          // 6 headlines x 5s decision = 30s session
export const DECIDE_SECS = 5;
export const MAX_MOVE_PCT = 12;   // hidden move in [-12%, +12%], never 0

// Deterministic PRNG for tests/demo seeding (mulberry32).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Map 32 VRF bytes (or any byte array) to a headline index + signed move.
// Same mapping the on-chain callback uses, so guest and VRF modes agree.
export function deriveRound(bytes) {
  if (!bytes || bytes.length < 4) throw new Error("need >=4 randomness bytes");
  const u = (bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 | bytes[3]) >>> 0;
  const headlineIdx = u % HEADLINES.length;
  let movePct = (u % (2 * MAX_MOVE_PCT)) - MAX_MOVE_PCT; // -12..11
  if (movePct >= 0) movePct += 1;                        // -12..-1, 1..12 (no zero)
  return { headlineIdx, headline: HEADLINES[headlineIdx], movePct };
}

export function settle({ pick, leverage, movePct, streak }) {
  if (pick !== "long" && pick !== "short") throw new Error("pick must be long|short");
  if (![1, 2, 3].includes(leverage)) throw new Error("leverage must be 1|2|3");
  if (!Number.isInteger(movePct) || movePct === 0 || Math.abs(movePct) > MAX_MOVE_PCT)
    throw new Error("movePct out of range");
  const dir = pick === "long" ? 1 : -1;
  const raw = dir * movePct * leverage * 10;             // points
  const won = raw > 0;
  const newStreak = won ? streak + 1 : 0;
  const streakBonus = won && newStreak >= 2 ? (newStreak - 1) * 15 : 0;
  return { points: raw + streakBonus, raw, streakBonus, won, streak: newStreak };
}

const BOT_NAMES = ["DipBuyerDan", "Shorty", "DiamondPaws", "ChartWizard", "FOMOFred"];
export function createGame(rng) {
  if (typeof rng !== "function") throw new Error("rng required");
  return {
    round: 0, score: 0, streak: 0, history: [], pending: null,
    bots: BOT_NAMES.map(name => ({ name, score: 0, streak: 0 })),
    rng,
  };
}
function rngBytes(rng) {
  return Uint8Array.from({ length: 32 }, () => Math.floor(rng() * 256));
}
// Draw the next round: headline is shown to the player, move stays hidden
// until settle. In the VRF build both come from the callback bytes; the move
// is kept in program state, never sent to the client before the pick.
export function drawRound(game) {
  if (game.round >= ROUNDS) throw new Error("game over");
  if (!game.pending) game.pending = deriveRound(rngBytes(game.rng));
  return { headline: game.pending.headline, round: game.round + 1 };
}
// Play one round: settle player pick and 5 bot picks against the drawn move.
export function playRound(game, pick, leverage) {
  if (game.round >= ROUNDS) throw new Error("game over");
  const { headline, movePct } = game.pending || deriveRound(rngBytes(game.rng));
  game.pending = null;
  const me = settle({ pick, leverage, movePct, streak: game.streak });
  game.score += me.points; game.streak = me.streak;
  const botResults = game.bots.map(bot => {
    const bPick = game.rng() < 0.5 ? "long" : "short";
    const bLev = 1 + Math.floor(game.rng() * 3);
    const r = settle({ pick: bPick, leverage: bLev, movePct, streak: bot.streak });
    bot.score += r.points; bot.streak = r.streak;
    return { name: bot.name, pick: bPick, leverage: bLev, points: r.points, score: bot.score };
  });
  game.round += 1;
  const entry = { round: game.round, headline, movePct, pick, leverage,
                  points: me.points, streak: me.streak, score: game.score, botResults };
  game.history.push(entry);
  return entry;
}
export function leaderboard(game) {
  return [{ name: "YOU", score: game.score },
          ...game.bots.map(b => ({ name: b.name, score: b.score }))]
    .sort((a, b) => b.score - a.score);
}
export function isOver(game) { return game.round >= ROUNDS; }
