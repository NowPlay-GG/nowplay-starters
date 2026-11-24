/**
 * Hearts' two rule sets: the game to 100, and one hand of it. Twenty minutes
 * is not a sitting, a hand is. The hand is what the daily and a duel deal
 * (`shortForm`), and every ladder rung is one hand. Ranked is the
 * game alone.
 *
 * The cartridge declares this list as `variants`, and `nowplay.json`'s
 * listing names the same variants, every field, for the portal to show.
 */
import type { GameVariant } from '@nowplay/sdk';

export const variants: readonly GameVariant[] = [
  { id: 'match', displayName: 'Game to 100', isDefault: true, isFullGame: true },
  // `single_hand` because a variant id is `[a-z0-9_]+`; the hyphen is the URL's.
  { id: 'single_hand', urlId: 'single-hand', displayName: 'Single hand' },
];
