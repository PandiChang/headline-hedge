//! Headline Hedge core logic.
//! The on-chain program wraps this with MagicBlock VRF: `request_round`
//! CPIs into the VRF program, the oracle callback delivers [u8; 32], and
//! `consume_randomness` derives headline+move with `derive_round` below —
//! the exact mapping web/game.js uses, so guest and on-chain modes agree.
pub const HEADLINES: [&str; 12] = [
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
pub const ROUNDS: u8 = 6;
pub const MAX_MOVE_PCT: i32 = 12;

/// Map VRF bytes to (headline_idx, signed move % in -12..=-1 | 1..=12).
pub fn derive_round(bytes: &[u8; 32]) -> (usize, i32) {
    let u = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    let headline_idx = (u as usize) % HEADLINES.len();
    let mut move_pct = (u % (2 * MAX_MOVE_PCT as u32)) as i32 - MAX_MOVE_PCT;
    if move_pct >= 0 { move_pct += 1; }
    (headline_idx, move_pct)
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Pick { Long, Short }

/// Settle one pick. Returns (points, new_streak). Mirrors web/game.js settle().
pub fn settle(pick: Pick, leverage: u8, move_pct: i32, streak: u32) -> Option<(i32, u32)> {
    if !(1..=3).contains(&leverage) || move_pct == 0 || move_pct.abs() > MAX_MOVE_PCT {
        return None;
    }
    let dir = if pick == Pick::Long { 1 } else { -1 };
    let raw = dir * move_pct * leverage as i32 * 10;
    if raw > 0 {
        let new_streak = streak + 1;
        let bonus = if new_streak >= 2 { (new_streak as i32 - 1) * 15 } else { 0 };
        Some((raw + bonus, new_streak))
    } else {
        Some((raw, 0))
    }
}

/// Per-player on-chain state (Anchor account layout mirrors these fields).
#[derive(Clone, Debug, Default)]
pub struct PlayerState {
    pub score: i32,
    pub streak: u32,
    pub round: u8,
    pub pending_move_pct: Option<i32>, // hidden until settle; set by VRF callback
}
impl PlayerState {
    pub fn apply_round(&mut self, pick: Pick, leverage: u8) -> Option<i32> {
        if self.round >= ROUNDS { return None; }
        let move_pct = self.pending_move_pct.take()?;
        let (points, streak) = settle(pick, leverage, move_pct, self.streak)?;
        self.score += points;
        self.streak = streak;
        self.round += 1;
        Some(points)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn derive_never_zero_and_bounded() {
        for i in 0..10_000u32 {
            let mut b = [0u8; 32];
            b[0..4].copy_from_slice(&i.wrapping_mul(2654435761).to_be_bytes());
            let (idx, mv) = derive_round(&b);
            assert!(idx < HEADLINES.len());
            assert!(mv != 0 && mv.abs() <= MAX_MOVE_PCT);
        }
    }
    #[test]
    fn settle_matches_js_model() {
        assert_eq!(settle(Pick::Long, 2, 5, 0), Some((100, 1)));
        assert_eq!(settle(Pick::Short, 3, 5, 4), Some((-150, 0)));
        assert_eq!(settle(Pick::Short, 1, -4, 2), Some((70, 3)));
        assert_eq!(settle(Pick::Long, 5, 1, 0), None);
        assert_eq!(settle(Pick::Long, 1, 0, 0), None);
    }
    #[test]
    fn state_machine_six_rounds_then_over() {
        let mut p = PlayerState::default();
        assert_eq!(p.apply_round(Pick::Long, 1), None); // no pending VRF round
        for _ in 0..ROUNDS {
            p.pending_move_pct = Some(5);
            assert!(p.apply_round(Pick::Long, 1).is_some());
        }
        p.pending_move_pct = Some(5);
        assert_eq!(p.apply_round(Pick::Long, 1), None); // game over
    }
}
