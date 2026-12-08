/**
 * Counter's position and its move.
 *
 * Counter: the count starts somewhere from 0 to 9, set by the seed. Two seats
 * take turns adding one or two to it, and whoever brings it to 20 or past
 * wins.
 *
 * Both types are plain JSON, because the platform stores the position between
 * moves as JSON and reads it back.
 */

/** Which side of the table: 0 is the seat called `P1`, 1 is `P2`. */
export type Player = 0 | 1;

/** The position. */
export interface CounterState {
  /** Whose turn it is. */
  toMove: Player;
  /** `null` while the game runs, then the side that won. Counter cannot end level, but `'draw'` stays in the type. */
  result: Player | 'draw' | null;
  /** The count. */
  n: number;
}

/**
 * Every field of the position, and whether a player may see it. Counter hides
 * nothing, so every field is `true`, and the cartridge says
 * `perfectInformation: true` rather than serving a view of its own.
 */
export const SHOWN = { toMove: true, result: true, n: true } as const satisfies Record<keyof CounterState, boolean>;

/** The position as a seat sees it: here, all of it. The board draws this. */
export type CounterView = Pick<CounterState, { [F in keyof typeof SHOWN]: (typeof SHOWN)[F] extends true ? F : never }[keyof typeof SHOWN]>;

/** One move: add one, or add two. */
export interface CounterMove {
  add: 1 | 2;
}
