/**
 * Three in a Row against the cartridge contract, its rules version pinned to
 * how it plays, and the rules themselves: a cartridge can conform and still
 * play the wrong game.
 */
import { describe, expect, it } from 'vitest';
import { bestMove, checkCartridge, mulberry32, parFingerprint, runsFor, simulateDeal, starsFor } from '@nowplay/sdk';
import manifest from '../../nowplay.json';
import threeInARowCartridge, { fork, THREE_IN_A_ROW_LADDER } from './cartridge';
import { applyMove, create } from './engine/rules';

/** The position after marking `cells` in order, `P1` first. */
const play = (...cells: number[]) => cells.reduce((state, cell) => applyMove(state, { cell }), create());

describe('the three-in-a-row cartridge conforms', () => {
  it('has nothing left to declare', () => {
    expect(checkCartridge(threeInARowCartridge, { listing: manifest.listing })).toEqual([]);
  });

  /**
   * If this fails, the game plays differently: add one to `rulesVersion` in
   * `cartridge.ts` and pin both numbers here in the same change.
   */
  it('pins its rules version to how it plays', async () => {
    expect({ rulesVersion: threeInARowCartridge.rulesVersion, fingerprint: await parFingerprint(threeInARowCartridge) })
      .toEqual({ rulesVersion: 2, fingerprint: '5bd1c9cb' });
  });
});

describe('the house and the ladder', () => {
  it('takes a winning square, and blocks one', () => {
    const house = (state: ReturnType<typeof create>) => bestMove(threeInARowCartridge as never, state, mulberry32(1));
    expect(house(play(0, 3, 1, 4))).toEqual({ cell: 2 });
    expect(house(play(0, 4, 1))).toEqual({ cell: 2 });
  });

  it('draws against itself, so every rung has a draw for par and room for a win', () => {
    for (const rung of THREE_IN_A_ROW_LADDER) {
      const { par } = simulateDeal(threeInARowCartridge as never, rung.seed, { runs: runsFor(threeInARowCartridge as never) });
      expect(par).toBe(0.5);
      expect(starsFor(1, par, rung.stars)).toBe(3);
    }
  });

  it('gives the fork to the seat that made it, and nobody else', () => {
    const before = play(0, 4, 8, 2);
    const after = applyMove(before, { cell: 6 });
    expect(fork.detect(before, { cell: 6 }, after, 'P1')).toBe(true);
    expect(fork.detect(before, { cell: 6 }, after, 'P2')).toBe(false);
  });
});

describe('the rules', () => {
  it('gives the game to the first seat with a line', () => {
    expect(play(0, 3, 1, 4, 2).result).toBe(0);
    expect(play(0, 2, 1, 4, 3, 6).result).toBe(1);
  });

  it('calls a full grid with no line a draw', () => {
    expect(play(0, 1, 2, 4, 3, 5, 7, 6, 8).result).toBe('draw');
  });

  it('offers only the empty squares, and nothing once the game is over', () => {
    expect(threeInARowCartridge.rules.legalActions(play(4))).toHaveLength(8);
    expect(threeInARowCartridge.rules.legalActions(play(0, 3, 1, 4, 2))).toEqual([]);
  });
});
