/**
 * hearts against the cartridge contract. **This test is the definition of done.**
 *
 * `checkCartridge` is the contract as runnable checks; `nowplay validate` runs
 * the same check. Hearts hides the hands, so the run is given a twin: the same
 * position with every card `viewer` cannot see dealt again, written without
 * `sample`.
 */
import { describe, expect, it } from 'vitest';
import { checkCartridge, parFingerprint, showScore } from '@nowplay/sdk';
import manifest from '../../nowplay.json';
import heartsCartridge, { HEARTS_SEATS, playerOf } from './cartridge';
import { compareCards } from './engine/rules';
import { PLAYERS, type HeartsState } from './engine/types';

/** Every hidden card dealt again among the seats `viewer` cannot see, keeping each seat's count. */
function twin(raw: unknown, viewer: string | null, rng: () => number): HeartsState {
  const state = raw as HeartsState;
  const me = viewer === null ? null : playerOf(viewer as `P${number}`);
  const hidden = PLAYERS.filter((p) => p !== me);
  const opening = state.phase === 'play' && state.trickNo === 0 && state.trick.length === 0;
  let pool = hidden.flatMap((p) => [...state.hands[p], ...state.passing[p]]);
  if (opening && pool.includes('2C')) pool = pool.filter((c) => c !== '2C');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const hands = state.hands.map((h) => [...h]);
  const passing = state.passing.map((h) => [...h]);
  for (const p of hidden) {
    const lead = opening && state.hands[p].includes('2C') ? ['2C'] : [];
    const n = state.hands[p].length - lead.length;
    passing[p] = pool.splice(0, state.passing[p].length);
    hands[p] = [...lead, ...pool.splice(0, n)].sort(compareCards);
  }
  const exchanged = state.exchanged === null ? null : state.exchanged.map((e, p) => (p === me ? e : { gave: [], got: [] }));
  const seed = `x${Array.from({ length: 4 }, () => Math.floor(rng() * 2 ** 32).toString(16).padStart(8, '0')).join('')}` as const;
  return { ...state, hands, passing, exchanged, seed };
}

describe('a hearts score reads as the penalty points the table counts', () => {
  const position = { ...heartsCartridge.rules.create(1), scores: [43, 51, 1, 0] };

  it('says the total where score ranks by its negation', () => {
    const scored = HEARTS_SEATS.map((seat) => heartsCartridge.score(position, seat));
    expect(scored).toEqual([-43, -51, -1, -0]);
    expect(scored.map((score) => showScore(heartsCartridge, score))).toEqual(['43 points', '51 points', '1 point', '0 points']);
  });
});

describe('the hearts cartridge conforms', () => {
  it('has nothing left to declare, as nowplay validate runs it', () => {
    expect(checkCartridge(heartsCartridge, { listing: manifest.listing })).toEqual([]);
  });

  it('has nothing left to declare when every view, evaluate and sample is held to a twin', () => {
    expect(checkCartridge(heartsCartridge, { listing: manifest.listing, twin })).toEqual([]);
  });

  /**
   * Item 21. If this fails, the game plays differently: add one to
   * `rulesVersion` in `cartridge.ts` and pin both numbers here in the same change.
   *
   * The print reads every deal par is simulated for, so it also moves when the
   * ladder, the tutorial or `shortForm` adds or moves a deal, though play did
   * not change. Then re-pin it without a bump, once you have shown that the
   * cartridge with those taken away prints what it printed before.
   */
  it('pins its rules version to how it plays', async () => {
    expect({ rulesVersion: heartsCartridge.rulesVersion, fingerprint: await parFingerprint(heartsCartridge) })
      .toEqual({ rulesVersion: 1, fingerprint: 'fbfc6555' });
  });

});
