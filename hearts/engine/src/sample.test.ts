/**
 * What a seat knows that a sampled world has to keep (item 19). Conformance
 * checks that a sample looks the same to the seat; these check what the seat
 * has worked out from play, which no view shows card by card.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@nowplay/sdk';
import heartsCartridge from './cartridge';
import { applyMove, create, DECK, legalMoves, suitOf } from './engine/rules';
import type { HeartsState } from './engine/types';

const samples = (s: HeartsState, seat: 'P1' | 'P2' | 'P3' | 'P4') =>
  Array.from({ length: 20 }, (_, i) => heartsCartridge.sample!(s, seat, mulberry32(i + 1)));

function playUntil(state: HeartsState, stop: (s: HeartsState) => boolean): HeartsState {
  let s = state;
  for (let i = 0; i < 5000 && !stop(s); i++) s = applyMove(s, legalMoves(s)[0]);
  return s;
}

/** Seed 11's first hand, passed and about to be led. */
const led = playUntil(create(11), (s) => s.phase === 'play');

describe('a sampled world keeps', () => {
  it('the cards a seat passed with the seat it passed them to', () => {
    const gave = led.exchanged![0].gave;
    for (const world of samples(led, 'P1')) expect(world.hands[1]).toEqual(expect.arrayContaining(gave));
  });

  it('the two of clubs with the seat about to lead it', () => {
    const viewer = (['P1', 'P2', 'P3', 'P4'] as const).find((_, p) => p !== led.toMove && !led.hands[p].includes('2C'))!;
    for (const world of samples(led, viewer)) expect(world.hands[led.toMove]).toContain('2C');
  });

  it('every suit a seat has shown out of away from that seat', () => {
    // P3 has shown out of clubs, and P1 holds none: the thirteen clubs it cannot
    // see are P2's and P4's, and a deal that ignored the void would give P3 about four.
    const clubs = DECK.filter((c) => suitOf(c) === 'C');
    const rest = DECK.filter((c) => suitOf(c) !== 'C');
    const s: HeartsState = {
      ...led,
      trickNo: 2,
      trick: [],
      toMove: 0,
      heartsBroken: true,
      exchanged: null,
      hands: [rest.slice(0, 13), [...clubs.slice(0, 7), ...rest.slice(26, 32)], rest.slice(13, 26), [...clubs.slice(7), ...rest.slice(32)]],
      voids: [[false, false, false, false], [false, false, false, false], [true, false, false, false], [false, false, false, false]],
    };
    for (const world of samples(s, 'P1')) expect(world.hands[2].filter((c) => suitOf(c) === 'C')).toEqual([]);
  });
});
