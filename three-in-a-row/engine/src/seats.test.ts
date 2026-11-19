/**
 * The seats: the one part of three-in-a-row's seam the scaffolder could write whole.
 *
 * The platform says `P1` and `P2`; the rules say `0` and `1`. Every move the
 * platform applies and every result it rates crosses `seatOf` and `playerOf`, so a
 * mapping that sent both seats to one side would put both players on one side
 * of the table.
 *
 * Green from the first run, beside `cartridge.test.ts`, which is red until the
 * rules exist. This one is not a claim that the game works; that one is. Keep
 * both, and add your seats here if your game seats more than two.
 */
import { describe, expect, it } from 'vitest';
import { THREE_IN_A_ROW_SEATS, playerOf, seatOf } from './cartridge';

describe('the seats', () => {
  it('maps every seat to a side of its own and back', () => {
    const sides = THREE_IN_A_ROW_SEATS.map(playerOf);
    expect(new Set(sides).size).toBe(THREE_IN_A_ROW_SEATS.length);
    for (const seat of THREE_IN_A_ROW_SEATS) expect(seatOf(playerOf(seat))).toBe(seat);
  });
});
