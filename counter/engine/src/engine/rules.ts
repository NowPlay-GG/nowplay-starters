/**
 * Counter's rules, as pure functions over `CounterState`. Nothing here knows
 * about the platform: `cartridge.ts` puts these into the platform's words.
 */
import { seed32, type Seed } from '@nowplay/sdk/utils/prng';
import type { CounterMove, CounterState } from './types';

/** The count that ends the game. */
const GOAL = 20;

/**
 * The opening position. The seed sets where the count starts, so the same seed
 * always deals the same game: no `Math.random()`, no clock.
 */
export function create(seed: Seed): CounterState {
  return { toMove: 0, result: null, n: seed32(seed) % 10 };
}

/** Add one or add two, until the game is over; then nothing. */
export function legalMoves(state: CounterState): CounterMove[] {
  return isOver(state) ? [] : [{ add: 1 }, { add: 2 }];
}

/** A new position, never a change to the one passed in. */
export function applyMove(state: CounterState, move: CounterMove): CounterState {
  const n = state.n + move.add;
  return { toMove: state.toMove === 0 ? 1 : 0, n, result: n >= GOAL ? state.toMove : null };
}

/** Every move adds at least one, so every line of play reaches the goal. */
export function isOver(state: CounterState): boolean {
  return state.result !== null;
}
