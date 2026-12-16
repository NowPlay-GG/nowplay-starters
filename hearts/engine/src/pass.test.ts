/**
 * The pass as a simultaneous phase (contract item 23): every seat
 * chooses its three cards at once, nobody sees another's choice, and the
 * cards change hands when the last seat commits.
 */
import { describe, expect, it } from 'vitest';
import { actionFromPayload, mulberry32, rolloutMove, withDefaults } from '@nowplay/sdk';
import heartsCartridge from './cartridge';
import { create, passOptions, rankOf } from './engine/rules';
import type { HeartsMove, HeartsState } from './engine/types';

const { rules } = heartsCartridge;
const phase = (s: HeartsState) => heartsCartridge.simultaneous?.(s) ?? [];
const apply = (s: HeartsState, moves: HeartsMove[]) => moves.reduce(rules.applyAction, s);

/** Each seat's first option at the opening of seed 11's first hand. */
const opening = create(11);
const commits = () => phase(opening).map((p) => p.actions[0]);

/** Every ordering of `xs`. */
const orders = <T,>(xs: T[]): T[][] =>
  xs.length <= 1 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));

describe('the pass', () => {
  it('lists every seat at once, each choosing three of its own thirteen cards', () => {
    const listed = phase(opening);
    expect(listed.map((p) => p.seat)).toEqual(['P1', 'P2', 'P3', 'P4']);
    expect(listed[0].actions).toEqual(rules.legalActions(opening));
    for (const [p, { actions }] of listed.entries()) {
      expect(actions).toHaveLength(286); // 13 choose 3
      for (const a of actions) {
        expect(a.k).toBe('pass');
        if (a.k === 'pass') expect(a.cards.every((c) => opening.hands[p].includes(c))).toBe(true);
      }
    }
  });

  it('resolves to the same position whatever order the four commits arrive in', () => {
    const ends = orders(commits()).map((order) => apply(opening, order));
    expect(ends).toHaveLength(24);
    for (const end of ends) expect(end).toEqual(ends[0]);
  });

  it('moves no card until the last seat commits, then every card at once', () => {
    const [p1, p2, p3, p4] = commits();
    const three = apply(opening, [p3, p1, p4]);
    expect(three.phase).toBe('pass');
    expect(phase(three).map((p) => p.seat)).toEqual(['P2']);
    expect(heartsCartridge.seatToMove(three)).toBe('P2');
    expect(three.hands.map((h) => h.length)).toEqual([10, 13, 10, 10]);

    const done = rules.applyAction(three, p2);
    expect(done.phase).toBe('play');
    expect(phase(done)).toEqual([]);
    expect(done.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    // The first hand passes left: each seat's three are with the seat after it.
    [p1, p2, p3, p4].forEach((move, p) => {
      if (move.k === 'pass') for (const c of move.cards) expect(done.hands[(p + 1) % 4]).toContain(c);
    });
  });

  it('keeps a commit sealed from every other seat until the pass resolves', () => {
    const [first, second] = phase(opening)[0].actions;
    const a = rules.applyAction(opening, first);
    const b = rules.applyAction(opening, second);
    for (const seat of ['P2', 'P3', 'P4'] as const) {
      expect(heartsCartridge.getStateForSeat!(a, seat)).toEqual(heartsCartridge.getStateForSeat!(b, seat));
      expect(heartsCartridge.sample!(a, seat, mulberry32(1))).toEqual(heartsCartridge.sample!(b, seat, mulberry32(1)));
      expect(heartsCartridge.publicAction!(first, seat)).toBeNull();
    }
    expect(heartsCartridge.publicAction!(first, null)).toBeNull();
    expect(heartsCartridge.getStateForSeat!(a, 'P1').myPassing).toEqual(first.k === 'pass' ? first.cards : null);
  });

  /**
   * A pass is one of 286, so the rollout bot judges it one ply deep, by
   * `evaluate`. The last seat's commit resolves the pass, so its ply lands in
   * the play: the hand has to count there too, or that seat passes at random.
   */
  it.each([
    ['first', 'P1' as const, 0, [] as number[]],
    ['last', 'P4' as const, 3, [0, 1, 2]],
  ])('judges a pass by the hand it keeps when its seat commits %s', (_, seat, p, before) => {
    const hand = ['2C', '3C', '4C', '5D', '6D', '7D', '8H', '9H', 'TH', 'JS', 'QS', 'KS', 'AS'];
    const dealt = opening.hands.map((h, q) => (q === p ? hand : h.filter((c) => !hand.includes(c))));
    const s = apply({ ...opening, hands: dealt }, before.map((q) => passOptions(dealt[q])[0]));
    const worth = (cards: string[]) => heartsCartridge.evaluate!(rules.applyAction(s, { k: 'pass', cards }), seat);
    expect(worth(['QS', 'KS', 'AS'])).toBeGreaterThan(worth(['2C', '3C', '4C']));
  });

  it('gives the bot that commits last a pass of its own choosing, not a random one', () => {
    const three = apply(opening, commits().slice(0, 3));
    // Seed 11's P4 holds 9C TC KC 6S 9S JS KS AS 3H 5H 9H TH KH: high ones are what it should shed.
    const third = [...three.hands[3]].map(rankOf).sort((a, b) => b - a)[2];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const move = rolloutMove<HeartsMove>(withDefaults(heartsCartridge), three, mulberry32(seed))!;
      expect(move.k === 'pass' && move.cards.every((c) => rankOf(c) >= third), JSON.stringify(move)).toBe(true);
    }
  });

  it('keeps the table near level through the pass, and does not snap to level when it resolves', () => {
    const mean = (s: HeartsState) => heartsCartridge.seats().reduce((n, seat) => n + heartsCartridge.evaluate!(s, seat), 0) / 4;
    expect(Math.abs(mean(opening) - 0.5)).toBeLessThan(0.05);
    const done = apply(opening, commits());
    const before = apply(opening, commits().slice(0, 3));
    for (const seat of heartsCartridge.seats()) {
      expect(Math.abs(heartsCartridge.evaluate!(done, seat) - heartsCartridge.evaluate!(before, seat))).toBeLessThan(0.2);
    }
  });

  it('takes the three cards in the order they were clicked', () => {
    const [p1] = commits();
    if (p1.k !== 'pass') throw new Error('not a pass');
    const clicked = { k: 'pass', cards: [p1.cards[2], p1.cards[0], p1.cards[1]] };
    expect(heartsCartridge.sameAction!(p1, clicked as HeartsMove)).toBe(true);
    expect(actionFromPayload(withDefaults(heartsCartridge), opening, clicked, phase(opening)[0].actions)).toEqual(p1);
    const other = phase(opening)[1].actions[0];
    expect(heartsCartridge.sameAction!(p1, other)).toBe(false);
  });

  it('calls two passes one move only when they hold the same cards, whatever is sent', () => {
    const same = (a: unknown, b: unknown) => heartsCartridge.sameAction!(a as HeartsMove, b as HeartsMove);
    expect(same({ k: 'pass', cards: ['2C', '3C', '4C'] }, { k: 'pass', cards: ['4C', '2C', '3C'] })).toBe(true);
    expect(same({ k: 'pass', cards: ['2C', '2C', '3C'] }, { k: 'pass', cards: ['2C', '3C', '3C'] })).toBe(false);
    expect(same({ k: 'pass', cards: ['2C', '3C', '4C'] }, { k: 'pass', cards: ['2C', '3C'] })).toBe(false);
    expect(same({ k: 'pass', cards: ['2C', '3C', '4C'] }, { k: 'pass', cards: ['2C', '3C', '5C'] })).toBe(false);
    expect(same({ k: 'pass', cards: ['2C', '3C', '4C'] }, { k: 'pass', cards: '2C3C4C' })).toBe(false);
    expect(same({ k: 'pass', cards: ['2C', '3C', '4C'] }, { k: 'play', c: '2C' })).toBe(false);
    expect(same({ k: 'play', c: '2C' }, { k: 'play', c: '2C' })).toBe(true);
    expect(same({ k: 'play', c: '2C' }, null)).toBe(false);
  });

  it('refuses a second commit from a seat, and cards a seat does not hold', () => {
    const [p1] = commits();
    const after = rules.applyAction(opening, p1);
    expect(() => rules.applyAction(after, p1)).toThrow();
    const mixed: HeartsMove = { k: 'pass', cards: [opening.hands[1][0], opening.hands[1][1], opening.hands[2][0]] };
    expect(() => rules.applyAction(opening, mixed)).toThrow();
    expect(() => rules.applyAction(opening, { k: 'pass', cards: opening.hands[1].slice(0, 2) })).toThrow();
  });
});
