/**
 * Hearts' feats: the moments a player does something this game has a name for.
 *
 * Each is a pure function of `(before, action, after, seat)`, and the platform
 * asks it of every seat on every move, whoever made it. The banner, the
 * achievement and the count in review are the platform's.
 *
 * ## The hand that just ended
 *
 * Two of them are about how a hand ended for a seat, and in Hearts the hand
 * usually ends on somebody else's card: whoever plays the thirteenth trick's
 * last card. So they read the hand on the move that ends it, for every seat,
 * whoever played that card. A hand ends once, so each seat reads it once.
 *
 * ## Where they run
 *
 * On the whole position in a live match, the tutorial and the showcase, and
 * in the browser against the mover's view for a deal the platform hosts: a
 * ladder rung, the daily, a duel. So they read only what every seat sees: the
 * trick, the hand number, the scores and the last hand's summary. Never
 * `hands`, which a view does not carry.
 */
import type { FeatDetector } from '@nowplay/sdk';
import { playerOf } from './seats';
import { QUEEN_OF_SPADES, suitOf } from './engine/rules';
import type { HeartsMove, HeartsState } from './engine/types';

type Detector = FeatDetector<HeartsState, HeartsMove>;

/** The hand this move ended, as its summary, or null: see the module comment. */
function endedHand(before: HeartsState, after: HeartsState): HeartsState['lastHand'] {
  const ended = after.handNo > before.handNo || (before.result === null && after.result !== null);
  return ended ? after.lastHand : null;
}

/** Every heart and the queen of spades in one hand: the other three take 26 each. */
export const shotTheMoon: Detector = {
  id: 'shot-the-moon',
  name: 'Shot the Moon',
  description: 'Took every heart and the queen of spades in one hand, and gave everyone else 26.',
  detect: (before, _action, after, seat) => endedHand(before, after)?.moon === playerOf(seat),
};

/** A hand with no point taken, when nobody shot the moon. */
export const cleanHand: Detector = {
  id: 'clean-hand',
  name: 'Clean Hand',
  description: 'Finished a hand without taking a single point.',
  detect: (before, _action, after, seat) => {
    const hand = endedHand(before, after);
    return hand !== null && hand.moon === null && hand.points[playerOf(seat)] === 0;
  },
};

/** The queen of spades thrown onto a trick of another suit, which she cannot win: somebody else takes her. */
export const slippedTheQueen: Detector = {
  id: 'slipped-the-queen',
  name: 'Slipped the Queen',
  description: 'Threw the queen of spades onto a trick you could not follow, for somebody else to take.',
  detect: (before, action, _after, seat) =>
    action.k === 'play' &&
    action.c === QUEEN_OF_SPADES &&
    before.toMove === playerOf(seat) &&
    before.trick.length > 0 &&
    suitOf(before.trick[0].c) !== 'S',
};

export const HEARTS_FEATS: readonly Detector[] = [shotTheMoon, cleanHand, slippedTheQueen];
