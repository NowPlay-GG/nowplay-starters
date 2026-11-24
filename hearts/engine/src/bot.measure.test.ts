/**
 * How the platform's bots play Hearts, measured. Not a gate.
 *
 * Skipped unless `MEASURE_BOTS` is set, because it plays whole games (seconds
 * each) and asserts nothing: it prints what the pass costs a bot to decide,
 * and whether the rollout bot (the opponent the platform seats when a game
 * brings none) beats a random mover. From `engine/`:
 *
 *   MEASURE_BOTS=8 npx vitest run src/bot.measure.test.ts
 *
 * `MEASURE_BOTS` is the number of games; seats rotate with the seed, so the
 * rollout bot sits in two seats of each game and a random mover in the others.
 * The rollout bot is handed a world its seat could be in (`worldFor`), as the
 * platform hands it one, never the deal. `MEASURE_BLIND=1` hands it an
 * `evaluate` that cannot see the hand (below).
 */
import { describe, it } from 'vitest';
import { bestMove, measureBots, rolloutMove, withDefaults, worldFor, type Seed, type StarCurve } from '@nowplay/sdk';
import heartsCartridge from './cartridge';
import { compareCards, rankOf } from './engine/rules';
import type { HeartsMove, HeartsState } from './engine/types';

const GAMES = Number(process.env.MEASURE_BOTS ?? 0);

/**
 * With `MEASURE_BLIND` set, the rollout bot judges positions as Hearts did
 * before its `evaluate` read the hand: scores and points taken only. Emptying
 * every hand is exactly that, since a hand's term is zero for no cards. It
 * asks whether the bot itself, not `evaluate`, can pass well.
 */
const BLIND = Boolean(process.env.MEASURE_BLIND);
const handless = (state: HeartsState): HeartsState => ({ ...state, hands: state.hands.map(() => []) });
const cartridge = withDefaults(
  BLIND ? { ...heartsCartridge, evaluate: (state: HeartsState, seat: Parameters<NonNullable<typeof heartsCartridge.evaluate>>[1]) => heartsCartridge.evaluate!(handless(state), seat) } : heartsCartridge,
);
const seeds: Seed[] = Array.from({ length: GAMES }, (_, i) => i + 1);

/** The rollout bot, handed a world its seat could be in. */
const rollout = (state: HeartsState, rng: () => number) =>
  rolloutMove<HeartsMove>(cartridge, worldFor(cartridge, state, cartridge.seatToMove(state), rng), rng)!;

const STARS = Number(process.env.MEASURE_STARS ?? 0);

/**
 * The ladder's star curves, as `ladder.ts` reports them. From `engine/`:
 *
 *   MEASURE_STARS=60 npx vitest run src/bot.measure.test.ts
 *
 * Each deal is a rung: the player in P1 and the house (`bestMove`, what a rung
 * is played against and par is simulated with) in the other three seats. So
 * each seed is its own `measureBots` call, with the lineup unrotated, and par
 * is the SDK's (`simulateDeal` at `runsFor`). Three stand-ins for the player:
 * the rollout bot (a decent player who plays differently from the house), a
 * random mover (the floor), and the house itself (par's own runs, for scale).
 * It prints, per stand-in, how far each game's score fell from par, and the
 * share of games earning at least each star on the curves below.
 */
describe.skipIf(STARS === 0)('the ladder, measured', () => {
  const house = (state: HeartsState, rng: () => number) => bestMove<HeartsMove>(cartridge, state, rng)!;
  const random = (state: HeartsState, rng: () => number) => {
    const moves = cartridge.rules.legalActions(state) as HeartsMove[];
    return moves[Math.floor(rng() * moves.length)];
  };
  // A score is minus the points taken, so it is at most 0, and a line above 0 is out of reach on a deal whose par is 0.
  const curves: StarCurve[] = [
    { one: -4, two: -2, three: 0 },
    { one: -4, two: -1, three: 0 },
    { one: -3, two: -1, three: 0 },
    { one: -2, two: -1, three: 0 },
  ];

  for (const variant of ['single_hand'] as const) {
    it(`prints score against par under ${variant}`, () => {
      const deals = STARS;
      const gaps: Record<string, number[]> = { house: [], rollout: [], random: [] };
      const pars: number[] = [];
      let parMs = 0;
      for (let i = 0; i < deals; i++) {
        const seed = 5001 + i;
        for (const name of Object.keys(gaps)) {
          let last: HeartsState | null = null;
          const started = performance.now();
          const m = measureBots<HeartsState, HeartsMove>(
            heartsCartridge,
            { player: { house, rollout, random }[name as 'house'], house },
            ['player', 'house', 'house', 'house'],
            { seeds: [seed], variant, stars: curves[0], observe: (_b, _a, after) => void (last = after) },
          );
          const par = m.pars![0];
          if (name === 'house') {
            parMs += performance.now() - started;
            if (par !== null) pars.push(par);
          }
          if (par !== null && last !== null) gaps[name].push(cartridge.score(last, 'P1') - par);
        }
      }
      const share = (xs: number[], at: (x: number) => boolean) => `${Math.round((100 * xs.filter(at).length) / xs.length)}%`;
      const sorted = [...pars].sort((a, b) => a - b);
      console.log(`${variant}: ${deals} deals; par p10 ${sorted[Math.floor(sorted.length * 0.1)]} p50 ${sorted[Math.floor(sorted.length / 2)]} p90 ${sorted[Math.floor(sorted.length * 0.9)]}; par + one game by the house ${(parMs / deals).toFixed(0)} ms a deal`);
      const q = (xs: number[], at: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(at * xs.length))];
      for (const [name, g] of Object.entries(gaps)) {
        console.log(`  ${name}: score - par p10 ${q(g, 0.1)} p25 ${q(g, 0.25)} p50 ${q(g, 0.5)} p75 ${q(g, 0.75)} p90 ${q(g, 0.9)}`);
      }
      console.log(`  par 0 (a clean hand is the best there is) on ${share(pars, (p) => p === 0)} of deals`);
      for (const c of curves) {
        console.log(`  curve ${c.one}/${c.two}/${c.three} (3★ out of reach on ${share(pars, (p) => p + c.three > 0)} of deals): ` +Object.entries(gaps).map(([name, g]) =>
          `${name} ≥1★ ${share(g, (x) => x >= c.one)} ≥2★ ${share(g, (x) => x >= c.two)} 3★ ${share(g, (x) => x >= c.three)}`).join(' | '));
      }
    }, 3_600_000);
  }
});

describe.skipIf(GAMES === 0)('the bots, measured', () => {
  /**
   * A pass is one move of 286, more than the default budget (`ROLLOUT_BUDGET`,
   * 4,000 plies) can look past evenly, so the rollout bot plays them in rounds
   * and keeps the better half of each: `evaluate` on the position one ply on
   * makes the first cuts, before the cards change hands or, for the last seat
   * to commit, just after, and the last rounds play the survivors into the
   * hand. This prices it: the same bot against itself with a pass of its
   * three highest cards.
   */
  it('prints how the rollout bot passes against a bot that passes high', () => {
    const highest = (state: HeartsState): HeartsMove => {
      const hand = [...state.hands[state.toMove]].sort((a, b) => rankOf(b) - rankOf(a) || compareCards(b, a));
      return { k: 'pass', cards: hand.slice(0, 3).sort(compareCards) };
    };
    const policies = {
      rollout,
      'rollout, passing its highest': (state: HeartsState, rng: () => number) =>
        state.phase === 'pass' ? highest(state) : rollout(state, rng),
    };
    const m = measureBots<HeartsState, HeartsMove>(heartsCartridge, policies, Object.keys(policies), { seeds });
    console.log(Object.entries(m.policies).map(([name, p]) => `win rate: ${name} ${p.winRate.toFixed(2)}`).join('\n'));
  });

  it('prints the pass decision cost and the rollout bot against a random mover', () => {
    const ms: Record<'pass' | 'play', number[]> = { pass: [], play: [] };
    const timed = (state: HeartsState, choose: () => HeartsMove): HeartsMove => {
      const started = performance.now();
      const move = choose();
      ms[state.phase].push(performance.now() - started);
      return move;
    };
    const policies = {
      rollout: (state: HeartsState, rng: () => number) => timed(state, () => rollout(state, rng)),
      random: (state: HeartsState, rng: () => number) => {
        const moves = cartridge.rules.legalActions(state) as HeartsMove[];
        return moves[Math.floor(rng() * moves.length)];
      },
    };
    const m = measureBots<HeartsState, HeartsMove>(heartsCartridge, policies, ['rollout', 'random'], { seeds });
    const summary = (xs: number[]) => {
      const sorted = [...xs].sort((a, b) => a - b);
      const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]?.toFixed(1);
      return `${xs.length} decisions, p50 ${at(0.5)} ms, p99 ${at(0.99)} ms, max ${at(1)} ms`;
    };
    console.log(
      [
        `games ${m.games}, unfinished ${m.unfinished}, plies p50 ${m.plies.p50} p99 ${m.plies.p99} max ${m.plies.max} (cap ${m.cap})`,
        `win rate: rollout ${m.policies.rollout.winRate.toFixed(2)}, random ${m.policies.random.winRate.toFixed(2)}`,
        `rollout, pass: ${summary(ms.pass)}`,
        `rollout, play: ${summary(ms.play)}`,
      ].join('\n'),
    );
  });
});
