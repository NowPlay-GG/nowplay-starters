/**
 * hearts against the cartridge contract. **This test is the definition of done.**
 *
 * `checkCartridge` is the contract as runnable checks; `nowplay validate` runs
 * the same check, with the twin `twin.ts` declares, and so does the platform,
 * whatever this file says.
 */
import { describe, expect, it } from 'vitest';
import { checkCartridge, parFingerprint, showScore } from '@nowplay/sdk';
import manifest from '../../nowplay.json';
import heartsCartridge, { HEARTS_SEATS } from './cartridge';
import twin from './twin';

describe('a hearts score reads as the penalty points the table counts', () => {
  const position = { ...heartsCartridge.rules.create(1), scores: [43, 51, 1, 0] };

  it('says the total where score ranks by its negation', () => {
    const scored = HEARTS_SEATS.map((seat) => heartsCartridge.score(position, seat));
    expect(scored).toEqual([-43, -51, -1, -0]);
    expect(scored.map((score) => showScore(heartsCartridge, score))).toEqual(['43 points', '51 points', '1 point', '0 points']);
  });
});

describe('the hearts cartridge conforms', () => {
  it('has nothing left to declare when every view, evaluate and sample is held to its twin, as nowplay validate runs it', () => {
    expect(checkCartridge(heartsCartridge, { listing: manifest.listing, twin })).toEqual([]);
    // The minute `nowplay validate` gives the same check. A builder's vitest 4
    // fails a test that ran past its timeout, synchronous or not.
  }, 60_000);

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
