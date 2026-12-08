/**
 * Counter against the cartridge contract: the same check `nowplay validate`
 * runs, and the rules version pinned to how the game plays.
 */
import { describe, expect, it } from 'vitest';
import { checkCartridge, parFingerprint } from '@nowplay/sdk';
import manifest from '../../nowplay.json';
import counterCartridge from './cartridge';

describe('the counter-react cartridge conforms', () => {
  it('has nothing left to declare', () => {
    expect(checkCartridge(counterCartridge, { listing: manifest.listing })).toEqual([]);
  });

  /**
   * If this fails, the game plays differently: add one to `rulesVersion` in
   * `cartridge.ts` and pin both numbers here in the same change.
   */
  it('pins its rules version to how it plays', async () => {
    expect({ rulesVersion: counterCartridge.rulesVersion, fingerprint: await parFingerprint(counterCartridge) })
      .toEqual({ rulesVersion: 1, fingerprint: 'ebbb3480' });
  });
});
