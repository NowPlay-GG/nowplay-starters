/**
 * Hearts' feats: the moments a player does something this game has a name for.
 *
 * Each is a pure function of `(before, action, after, seat)`, and the platform
 * asks it only of the seat that moved. The banner, the achievement and the
 * count in review are the platform's.
 *
 * ## The hand that just ended
 *
 * Two of them are about how a hand ended for a seat, and in Hearts the hand
 * usually ends on somebody else's card: whoever plays the thirteenth trick's
 * last card. So each seat reads the hand on its **own first move of the next
 * one**, its pass (or, in a hand with no pass, its card to the first trick),
 * when `before.lastHand` is the hand just scored. Every seat makes exactly one
 * such move a hand, so a hand is read once per seat.
 *
 * The game's last hand has no next one. It is read on the move that ends the
 * game, and so only by the seat that played that card.
 * A known limit: a moon or a clean hand in a game's last hand (so every one
 * in a single hand: the ladder, the daily, the tutorial) reaches only the seat
 * whose card ended it, one time in four. The platform asks a feat of the mover
 * alone; asking every seat at a hand's end would lift it.
 *
 * ## Where they run
 *
 * On the whole position in a live match, the tutorial and the showcase, and
 * in the browser against the mover's view for a deal the platform hosts: a
 * ladder rung, the daily, a duel. So they read only what every seat sees: the
 * trick, the hand number, the scores and the last hand's summary. Never
 * `hands`, which a view does not carry.
 */
import type { FeatDetector, SeatId } from '@nowplay/sdk';
import { playerOf } from './seats';
import { passOffset, QUEEN_OF_SPADES, suitOf } from './engine/rules';
import type { HeartsMove, HeartsState } from './engine/types';

type Detector = FeatDetector<HeartsState, HeartsMove>;

/** The hand this seat's move closes for it, as its summary, or null: see the module comment. */
function closedHand(before: HeartsState, action: HeartsMove, after: HeartsState, seat: SeatId): HeartsState['lastHand'] {
  if (before.result === null && after.result !== null) return before.toMove === playerOf(seat) ? after.lastHand : null;
  const firstOfHand = action.k === 'pass' || (before.trickNo === 0 && passOffset(before.handNo) === 0);
  return before.handNo > 0 && firstOfHand ? before.lastHand : null;
}

/** Every heart and the queen of spades in one hand: the other three take 26 each. */
export const shotTheMoon: Detector = {
  id: 'shot-the-moon',
  name: 'Shot the Moon',
  description: 'Took every heart and the queen of spades in one hand, and gave everyone else 26.',
  detect: (before, action, after, seat) => closedHand(before, action, after, seat)?.moon === playerOf(seat),
};

/** A hand with no point taken, when nobody shot the moon. */
export const cleanHand: Detector = {
  id: 'clean-hand',
  name: 'Clean Hand',
  description: 'Finished a hand without taking a single point.',
  detect: (before, action, after, seat) => {
    const hand = closedHand(before, action, after, seat);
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
