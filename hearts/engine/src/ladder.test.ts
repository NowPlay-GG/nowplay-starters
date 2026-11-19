/**
 * Hearts' ladder. The curves are measured, in `ladder.ts`; this holds
 * the shape the measurement was read into, and that every star can be earned.
 */
import { describe, expect, it } from 'vitest';
import { HEARTS_LADDER } from './ladder';

/**
 * The best score a hand can end on: minus the points taken, so 0, by a clean
 * hand or by shooting the moon. Par is a score too, so it is at most 0, and on
 * a deal whose par is 0 any star line above par is above this.
 */
const BEST = 0;

describe('the hearts ladder', () => {
  it('is single hands', () => {
    expect(HEARTS_LADDER.length).toBeGreaterThanOrEqual(3);
    expect(HEARTS_LADDER.every((s) => s.rules === 'single_hand')).toBe(true);
  });

  it('never gets easier as it climbs', () => {
    for (let i = 1; i < HEARTS_LADDER.length; i++) {
      const [before, here] = [HEARTS_LADDER[i - 1], HEARTS_LADDER[i]];
      for (const star of ['one', 'two', 'three'] as const) {
        expect(here.stars[star], `${here.id} asks less for ${star} than ${before.id}`).toBeGreaterThanOrEqual(before.stars[star]);
      }
    }
  });

  /**
   * A star line is par plus an offset, and par is stored for good. Par reaches
   * 0 (on a quarter of the deals measured), so an offset above 0 is a star
   * no player can earn on that deal, ever. Every offset at or below 0 is within
   * reach of every par, which is at most `BEST`.
   */
  it('asks for no score above the best a hand can end on, on any deal', () => {
    for (const step of HEARTS_LADDER) {
      for (const star of ['one', 'two', 'three'] as const) {
        expect(step.stars[star], `${step.id}'s ${star}-star line can sit above ${BEST}`).toBeLessThanOrEqual(0);
      }
    }
  });

});
