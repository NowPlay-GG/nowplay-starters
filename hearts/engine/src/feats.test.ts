/**
 * Hearts' feats: each fires on the move it names, for the seat that
 * made it, and says the same of a seat's served view as of the whole position.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@nowplay/sdk';
import heartsCartridge, { seatOf } from './cartridge';
import { HEARTS_FEATS } from './feats';
import { applyMove, create, legalMoves } from './engine/rules';
import type { HeartsMove, HeartsState } from './engine/types';

const feat = (id: string) => HEARTS_FEATS.find((f) => f.id === id)!;

/** The last trick of a hand: P1 to play its last card, P2 having taken `taken[1]` points so far. */
function lastCard(variant: HeartsState['variant'], taken: number[]): HeartsState {
  return {
    ...create(3, variant),
    phase: 'play',
    trickNo: 12,
    heartsBroken: true,
    hands: [['6C'], [], [], []],
    trick: [{ p: 1, c: '3C' }, { p: 2, c: '4C' }, { p: 3, c: '5C' }],
    toMove: 0,
    taken,
  };
}

/** What every feat says of a move by `seat`. */
const fired = (before: HeartsState, move: HeartsMove, after: HeartsState, seat: string) =>
  HEARTS_FEATS.filter((f) => f.detect(before, move, after, seat as never)).map((f) => f.id);

describe('the hand a seat closes', () => {
  it('is read on the move that ends the game, by the seat that played it', () => {
    const before = lastCard('single_hand', [26, 0, 0, 0]);
    const move: HeartsMove = { k: 'play', c: '6C' };
    const after = applyMove(before, move);
    expect(after.lastHand?.moon).toBe(0);
    expect(fired(before, move, after, 'P1')).toEqual(['shot-the-moon']);
  });

  it('is read on a seat\'s first move of the next hand, not on the move that ended this one', () => {
    const before = lastCard('match', [0, 26, 0, 0]);
    const move: HeartsMove = { k: 'play', c: '6C' };
    const next = applyMove(before, move);
    expect(fired(before, move, next, 'P1')).toEqual([]);

    // P2 shot the moon and P1 played the card that ended it: P2 is told on its pass.
    const pass = legalMoves({ ...next, toMove: 1 })[0];
    expect(fired(next, pass, applyMove(next, pass), 'P2')).toEqual(['shot-the-moon']);
  });

  it('gives a clean hand to a seat that took nothing, and not to the other three when the moon is shot', () => {
    const clean = lastCard('match', [5, 21, 0, 0]);
    const next = applyMove(clean, { k: 'play', c: '6C' });
    const pass3 = legalMoves({ ...next, toMove: 2 })[0];
    expect(fired(next, pass3, applyMove(next, pass3), 'P3')).toEqual(['clean-hand']);

    const shot = applyMove(lastCard('match', [0, 26, 0, 0]), { k: 'play', c: '6C' });
    const pass = legalMoves({ ...shot, toMove: 2 })[0];
    expect(fired(shot, pass, applyMove(shot, pass), 'P3')).toEqual([]);
  });
});

describe('slipping the queen', () => {
  const trick = (lead: string): HeartsState => ({
    ...create(3),
    phase: 'play',
    trickNo: 4,
    hands: [['QS', '2H'], [], [], []],
    trick: [{ p: 3, c: lead }],
    toMove: 0,
  });

  it('fires when the queen of spades goes onto a trick of another suit', () => {
    const before = trick('9D');
    const move: HeartsMove = { k: 'play', c: 'QS' };
    expect(feat('slipped-the-queen').detect(before, move, applyMove(before, move), 'P1')).toBe(true);
  });

  it('does not fire when spades were led, or for another card', () => {
    const spades = trick('9S');
    expect(feat('slipped-the-queen').detect(spades, { k: 'play', c: 'QS' }, applyMove(spades, { k: 'play', c: 'QS' }), 'P1')).toBe(false);
    const heart = trick('9D');
    expect(feat('slipped-the-queen').detect(heart, { k: 'play', c: '2H' }, applyMove(heart, { k: 'play', c: '2H' }), 'P1')).toBe(false);
  });
});

describe('one reading of a hand per seat', () => {
  it('fires a hand\'s moon or clean hand for a seat once when it earned one, and never twice', () => {
    let earnedChecked = 0;
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      const rng = mulberry32(seed);
      let s = create(seed);
      const reads = new Map<string, number>(); // `${hand}:${seat}` → feats fired about that hand
      const hands: { hand: number; lastHand: NonNullable<HeartsState['lastHand']>; lastCard: number; final: boolean }[] = [];
      for (let ply = 0; ply < 1200 && s.result === null; ply++) {
        const moves = legalMoves(s);
        const move = moves[Math.floor(rng() * moves.length)];
        const seat = seatOf(s.toMove);
        const next = applyMove(s, move);
        const ended = next.result !== null;
        if (ended || next.handNo !== s.handNo) hands.push({ hand: s.handNo, lastHand: next.lastHand!, lastCard: s.toMove, final: ended });
        // A reading on the game's last move is about that hand; any other is about the hand before.
        const about = ended ? s.handNo : s.handNo - 1;
        for (const id of fired(s, move, next, seat)) {
          if (id === 'slipped-the-queen') continue;
          reads.set(`${about}:${seat}`, (reads.get(`${about}:${seat}`) ?? 0) + 1);
        }
        s = next;
      }
      for (const { hand, lastHand, lastCard, final } of hands) {
        for (let p = 0; p < 4; p++) {
          const earned = lastHand.moon === p || (lastHand.moon === null && lastHand.points[p] === 0);
          const asked = !final || lastCard === p;
          const count = reads.get(`${hand}:${seatOf(p as 0)}`) ?? 0;
          expect(count, `seed ${seed}, hand ${hand}, P${p + 1}`).toBe(earned && asked ? 1 : 0);
          if (earned && asked) earnedChecked++;
        }
      }
    }
    expect(earnedChecked).toBeGreaterThan(10);
  });
});

/**
 * A feat runs in the browser too, against what the mover is served, on a deal
 * the platform hosts: a ladder rung, the daily, a duel. So it must say the same of
 * the views as of the positions, or the banner and the server's record disagree.
 */
describe('a feat on the served view', () => {
  it('agrees with the whole position for every move of played games, and fires somewhere', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const rng = mulberry32(seed);
      let s = create(seed);
      for (let ply = 0; ply < 1200 && s.result === null; ply++) {
        const moves = legalMoves(s);
        const move = moves[Math.floor(rng() * moves.length)];
        const seat = seatOf(s.toMove);
        const next = applyMove(s, move);
        const whole = fired(s, move, next, seat);
        const view = (x: HeartsState) => heartsCartridge.getStateForSeat!(x, seat) as unknown as HeartsState;
        expect(fired(view(s), move, view(next), seat)).toEqual(whole);
        whole.forEach((id) => seen.add(id));
        s = next;
      }
    }
    // The moon is too rare for random play to reach; the tests above place one.
    expect(seen).toContain('clean-hand');
    expect(seen).toContain('slipped-the-queen');
  });
});
