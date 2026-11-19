/**
 * Hearts' tutorial: one guided hand, through the platform's tutorial runner.
 *
 * Steps are data. Each asks for one of the learner's moves as seat P1, and the
 * runner plays the other three seats with the house between them, the same
 * opponent every learner meets, so the deal below plays the same way for
 * everyone. The seed was chosen by playing the house against a learner who
 * follows the steps, for a hand that reaches the pass, following suit, the
 * queen and broken hearts in the first five turns. Changing the seed, the
 * steps or how the house plays re-deals that hand: `tutorial.test.ts` plays
 * every line the steps accept to the end, and conformance plays the hinted one.
 *
 * Dealt under `single_hand`, so the showcase games after it are a hand each,
 * not a game to 100.
 */
import type { TutorialSpec } from '@nowplay/sdk';
import { suitOf } from './engine/rules';
import type { HeartsMove, Variant } from './engine/types';

const play = (c: string): HeartsMove => ({ k: 'play', c });
const plays = (suit: string) => (m: HeartsMove) => m.k === 'play' && suitOf(m.c) === suit;

export const HEARTS_TUTORIAL: TutorialSpec<HeartsMove, Variant> = {
  seed: 70,
  rules: 'single_hand',
  steps: [
    {
      text: 'Pass three cards to the player on your left: both of your diamonds, and the king of spades.',
      why: 'With no diamonds left you may throw away anything when diamonds are led, and the king of spades is the card that wins a spade trick just as somebody drops the queen on it.',
      // Exactly these three: a pass that kept the seven of spades' company differently deals the house a
      // different hand to answer with, and the lesson after next needs the seven (tutorial.test.ts).
      expect: { k: 'pass', cards: ['5D', '9D', 'KS'] },
      rejection: 'Pass both diamonds and the king of spades: a suit you hold none of is what lets you get rid of cards later.',
    },
    {
      text: 'The two of clubs leads the first trick. Follow suit with a club, a high one.',
      why: 'Nobody may play a heart or the queen of spades to the first trick, so it costs nothing to take, and a high club gone now cannot win you a costly trick later.',
      expect: play('QC'),
      accepts: plays('C'),
      rejection: 'Clubs were led and you hold clubs, so you must play one.',
    },
    {
      text: 'Diamonds are led and you have none, so you may play anything: drop the queen of spades you were passed.',
      why: 'She costs thirteen points, the ace of diamonds will take this trick, and she goes with it to somebody else.',
      expect: play('QS'),
      rejection: 'You may play anything here, and the queen of spades is the card you most want rid of.',
    },
    {
      text: 'Diamonds again. Throw a heart, and hearts are broken.',
      why: 'Nobody may lead a heart until one has been thrown on another suit, and each heart costs a point to whoever takes it, unless one player takes all of them and the queen: that is shooting the moon.',
      expect: play('AH'),
      accepts: plays('H'),
      rejection: 'Throw a heart: one of the cards that cost points, onto a trick you cannot win.',
    },
    {
      text: 'A spade is led and you must follow. Play the seven, under the jack.',
      why: 'Your ace would win the trick, and the player who wins leads the next one, often into a trick full of hearts.',
      expect: play('7S'),
      rejection: 'Duck: the seven goes under the jack, and somebody else takes the trick.',
    },
    {
      text: 'Hearts are led. Play whichever heart you like; ask the coach for the safest.',
    },
  ],
  showcaseSeeds: [7001, 7002],
};
