/** Hearts' rules, one at a time: the things conformance cannot know a Hearts game must do. */
import { describe, expect, it } from 'vitest';
import heartsCartridge from './cartridge';
import { applyMove, create, handPoints, legalMoves, passOffset, playableCards } from './engine/rules';
import type { HeartsState } from './engine/types';

/** Play the first legal move until `stop` says so. */
function playUntil(state: HeartsState, stop: (s: HeartsState) => boolean): HeartsState {
  let s = state;
  for (let i = 0; i < 5000 && !stop(s); i++) s = applyMove(s, legalMoves(s)[0]);
  return s;
}

/** Hand `handNo`'s pass, every seat passing its three lowest cards: who received what. */
function receivers(handNo: number): number[] {
  const s = { ...create(11), handNo };
  const gave = s.hands.map((h) => h.slice(0, 3));
  const after = playUntil(s, (x) => x.phase === 'play');
  return gave.map((cards) => after.hands.findIndex((h) => cards.every((c) => h.includes(c))));
}

describe('hearts', () => {
  it('deals 13 distinct cards to each of four seats', () => {
    const s = create(7);
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(s.hands.flat()).size).toBe(52);
  });

  it('passes left, right, across, then holds', () => {
    expect([0, 1, 2, 3, 4].map(passOffset)).toEqual([1, 3, 2, 0, 1]);
  });

  it('passes three cards to the left on the first hand, then the two of clubs leads', () => {
    let s = create(11);
    const gave = s.hands.map((h) => h.slice(0, 3));
    s = playUntil(s, (x) => x.phase === 'play');
    for (let p = 0; p < 4; p++) {
      for (const c of gave[p]) expect(s.hands[(p + 1) % 4]).toContain(c);
    }
    expect(s.hands[s.toMove]).toContain('2C');
    expect(legalMoves(s)).toEqual([{ k: 'play', c: '2C' }]);
  });

  it('passes to the right on the second hand and across on the third', () => {
    expect(receivers(1)).toEqual([3, 0, 1, 2]);
    expect(receivers(2)).toEqual([2, 3, 0, 1]);
  });

  it('holds on the fourth hand: no pass, and the two of clubs leads at once', () => {
    const s = playUntil(create(5), (x) => x.handNo === 3 || x.result !== null);
    expect(s.handNo).toBe(3);
    expect(s.phase).toBe('play');
    expect(heartsCartridge.simultaneous?.(s) ?? []).toEqual([]);
    expect(legalMoves(s)).toEqual([{ k: 'play', c: '2C' }]);
  });

  it('keeps hearts and the queen of spades off the first trick when it can', () => {
    const s = { ...create(3), phase: 'play' as const, trick: [{ p: 0 as const, c: '2C' }], trickNo: 0 };
    expect(playableCards(s, ['QS', '5H', '9D'])).toEqual(['9D']);
    expect(playableCards(s, ['QS', '3C'])).toEqual(['3C']);
    // Nothing but hearts and the queen: a heart, never the queen (#the-first-trick).
    expect(playableCards(s, ['QS', '5H'])).toEqual(['5H']);
  });

  it('will not lead hearts until they are broken, unless that is all there is', () => {
    const s = { ...create(3), phase: 'play' as const, trick: [], trickNo: 4, heartsBroken: false };
    expect(playableCards(s, ['5H', '9D', 'QS'])).toEqual(['9D', 'QS']);
    expect(playableCards(s, ['5H', 'AH'])).toEqual(['5H', 'AH']);
    expect(playableCards({ ...s, heartsBroken: true }, ['5H', '9D'])).toEqual(['5H', '9D']);
  });

  it('breaks hearts when one is discarded, not when one is led from a hand of nothing else', () => {
    const base: HeartsState = {
      ...create(3),
      phase: 'play',
      trickNo: 4,
      heartsBroken: false,
      hands: [['5H', 'AH'], ['3D', '8H'], ['4C', '6D'], ['7S', '9S']],
      toMove: 0,
    };
    const led = applyMove(base, { k: 'play', c: '5H' });
    expect(led.heartsBroken).toBe(false);
    const followed = applyMove(led, { k: 'play', c: '8H' });
    expect(followed.heartsBroken).toBe(false);
    const broken = applyMove({ ...base, toMove: 3, hands: [['5H'], ['8H'], ['4H'], ['2H', '7S']], trick: [{ p: 2, c: '6D' }] }, { k: 'play', c: '2H' });
    expect(broken.heartsBroken).toBe(true);
  });

  it('scores 1 a heart and 13 the queen, and shooting the moon gives everyone else 26', () => {
    expect(handPoints([13, 5, 8, 0]).points).toEqual([13, 5, 8, 0]);
    expect(handPoints([0, 26, 0, 0])).toEqual({ points: [26, 0, 26, 26], moon: 1 });
  });

  it('every hand scores 26 points in all, or 78 when the moon is shot', () => {
    let s = create(5);
    s = playUntil(s, (x) => x.handNo === 1 || x.result !== null);
    const total = s.scores.reduce((a, b) => a + b, 0);
    expect([26, 78]).toContain(total);
  });

  it('plays to 100 and the lowest score wins', () => {
    for (const seed of [1, 2, 3, 'x0123456789abcdef0123456789abcdef' as const]) {
      const s = playUntil(create(seed), (x) => x.result !== null);
      expect(s.result).not.toBeNull();
      expect(Math.max(...s.scores)).toBeGreaterThanOrEqual(100);
      if (s.result !== 'draw') expect(s.scores[s.result!]).toBe(Math.min(...s.scores));
    }
  });

  it('plays a single hand under single_hand: the hand scored, and the fewest points wins', () => {
    for (const seed of [1, 2, 3]) {
      const s = playUntil(create(seed, 'single_hand'), (x) => x.result !== null);
      expect(s.handNo).toBe(0);
      expect(s.scores).toEqual(s.lastHand!.points);
      if (s.result !== 'draw') expect(s.scores[s.result!]).toBe(Math.min(...s.scores));
    }
  });

  it('refuses a rule set it does not have, rather than playing to 100', () => {
    expect(() => create(9, 'bogus' as never)).toThrow(/bogus/);
  });

  it('plays the game to 100 when no rule set is named, null included', () => {
    expect(create(9, null as never)).toEqual(create(9, 'match'));
  });

  it('shares the win between seats tied on the lowest score', () => {
    // The last card of a hand that takes P1 to 110 and leaves P2 and P3 level on 50.
    const last: HeartsState = {
      ...create(3),
      phase: 'play',
      trickNo: 12,
      heartsBroken: true,
      hands: [[], [], [], ['6C']],
      trick: [{ p: 0, c: '3C' }, { p: 1, c: '4C' }, { p: 2, c: '5C' }],
      toMove: 3,
      taken: [20, 0, 0, 6],
      scores: [90, 50, 50, 70],
    };
    const over = applyMove(last, { k: 'play', c: '6C' });
    expect(over.scores).toEqual([110, 50, 50, 76]);
    expect(over.result).toBe('draw');
    expect(heartsCartridge.rules.terminalValue(over)).toEqual({ P1: 0, P2: 0.5, P3: 0.5, P4: 0 });
  });

  it('ends the game on a hand that takes a seat to exactly 100', () => {
    const last: HeartsState = {
      ...create(3),
      phase: 'play',
      trickNo: 12,
      heartsBroken: true,
      hands: [[], [], [], ['6C']],
      trick: [{ p: 0, c: '3C' }, { p: 1, c: '4C' }, { p: 2, c: '5C' }],
      toMove: 3,
      taken: [10, 0, 0, 16],
      scores: [90, 50, 40, 70],
    };
    const over = applyMove(last, { k: 'play', c: '6C' });
    expect(over.scores).toEqual([100, 50, 40, 86]);
    expect(over.result).toBe(2);
  });

  it('marks a seat void in every other suit when it leads a heart before hearts are broken', () => {
    const s: HeartsState = { ...create(3), phase: 'play', trickNo: 4, heartsBroken: false, hands: [['5H', 'AH'], ['3D'], ['4C'], ['7S']], toMove: 0 };
    expect(applyMove(s, { k: 'play', c: '5H' }).voids[0]).toEqual([true, true, true, false]);
  });

  it('marks a seat void in clubs and diamonds when it plays a heart to the first trick', () => {
    const s: HeartsState = { ...create(3), phase: 'play', trickNo: 0, trick: [{ p: 0, c: '2C' }], hands: [[], ['QS', '5H'], ['4C'], ['7S']], toMove: 1 };
    expect(applyMove(s, { k: 'play', c: '5H' }).voids[1]).toEqual([true, true, false, false]);
  });
});

describe('what a move is worth', () => {
  it('is the points a trick costs the seat that takes it, as a loss', () => {
    const s: HeartsState = {
      ...create(3),
      phase: 'play',
      trickNo: 5,
      heartsBroken: true,
      hands: [[], [], [], ['6C', '2D']],
      trick: [{ p: 0, c: '3C' }, { p: 1, c: 'QS' }, { p: 2, c: '5H' }],
      toMove: 3,
    };
    expect(heartsCartridge.valueOf(s, { k: 'play', c: '6C' }, 'P4')).toEqual({ points: -14, note: 'you take the trick' });
  });
});

describe('the score', () => {
  it('is higher for the better seat: the penalty total, negated', () => {
    const s = { ...create(3), scores: [40, 12, 70, 3], taken: [1, 13, 0, 0] };
    expect(heartsCartridge.seats().map((seat) => heartsCartridge.score(s, seat))).toEqual([-41, -25, -70, -3]);
  });

  it('is shown to the table as the penalty points players count', () => {
    const s = { ...create(3), scores: [40, 12, 70, 3], taken: [1, 13, 0, 0] };
    const view = heartsCartridge.getStateForSeat!(s, 'P2');
    expect({ scores: view.scores, taken: view.taken }).toEqual({ scores: [40, 12, 70, 3], taken: [1, 13, 0, 0] });
  });
});
