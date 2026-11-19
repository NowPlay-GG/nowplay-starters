/**
 * Hearts' ladder: four single hands.
 *
 * Every rung is played against the house in the other three seats, the
 * opponent par is simulated with, so `opponent` is a name and only a name.
 * Hearts hides the hands, so a rung's `seed` names its deal and is not it: the
 * platform deals each rung from a seed it derives privately. Editing one
 * re-deals the rung and re-simulates its par, so treat all four as permanent.
 *
 * ## A score has a ceiling
 *
 * A score is minus the points taken, so the best a hand can end on is 0: a
 * clean hand, or the moon. Par is a score, and on 17% of the deals measured it
 * is 0 already. A star line is par plus an offset, so **an offset above 0 is a
 * star nobody can earn on such a deal**, and par is stored for good. Every
 * line here is at or below 0, so three stars is matching the house, which on
 * a par-0 deal means a clean hand. `ladder.test.ts` holds every line to the
 * ceiling, which covers every deal, since par is at most 0. A curve that
 * asked more of a deal with room to spare needs the platform to clamp a line to the best
 * score, which a cartridge cannot yet declare.
 *
 * ## The curves, measured
 *
 * `bot.measure.test.ts` (`MEASURE_STARS=150`) simulates par as the platform
 * does (`simulateDeal` at `runsFor`, through `measureBots`) on 150 single
 * hands, and plays each deal from P1 against three house seats with three
 * stand-ins for a player: the rollout bot (decent, and playing differently
 * from the house), a random mover (the floor) and the house itself (par's own
 * runs). Par runs from 15 points to 0 (p10 to p90, median 5). The share of
 * games earning at least each star:
 *
 * | rung  | curve    | player  | at least 1★ | at least 2★ | 3★  |
 * |-------|----------|---------|------------:|------------:|----:|
 * | rosa  | -4/-2/0  | rollout | 89%         | 83%         | 72% |
 * | rosa  | -4/-2/0  | random  | 46%         | 35%         | 26% |
 * | abel  | -4/-1/0  | rollout | 89%         | 79%         | 72% |
 * | abel  | -4/-1/0  | random  | 46%         | 31%         | 26% |
 * | noor  | -3/-1/0  | rollout | 87%         | 79%         | 72% |
 * | noor  | -3/-1/0  | random  | 40%         | 31%         | 26% |
 * | tomas | -2/-1/0  | rollout | 83%         | 79%         | 72% |
 * | tomas | -2/-1/0  | random  | 35%         | 31%         | 26% |
 *
 * **One hand is mostly the deal**, and the ceiling leaves the climb to the
 * floor and the two-star line. The queen is 13 points on her own, so a random
 * mover dealt a hand that dodges her matches the house a quarter of the time.
 * The rollout bot plays each move out where the house looks one move deep, and
 * beats par by a point at the median.
 *
 * **The shares are the claim; the absolute numbers are not.** Re-measure before
 * moving a curve, and keep the ordering: `ladder.test.ts` holds it.
 */
import type { LadderStep } from '@nowplay/sdk';
import type { Variant } from './engine/types';

export const HEARTS_LADDER: readonly LadderStep<Variant>[] = [
  { id: 'rosa', opponent: 'Rosa', seed: 1001, rules: 'single_hand', stars: { one: -4, two: -2, three: 0 } },
  { id: 'abel', opponent: 'Abel', seed: 1002, rules: 'single_hand', stars: { one: -4, two: -1, three: 0 } },
  { id: 'noor', opponent: 'Noor', seed: 1003, rules: 'single_hand', stars: { one: -3, two: -1, three: 0 } },
  { id: 'tomas', opponent: 'Tomas', seed: 1004, rules: 'single_hand', stars: { one: -2, two: -1, three: 0 } },
];
