/**
 * Three in a Row's position and its move.
 *
 * Three in a Row: two seats take turns marking an empty square of a three by
 * three grid. The first to mark a whole row, column or diagonal wins; a full
 * grid with no line is a draw.
 *
 * Both types are plain JSON, because the platform stores the position between
 * moves as JSON and reads it back.
 */

/** Which side of the table: 0 is the seat called `P1`, who marks first; 1 is `P2`. */
export type Player = 0 | 1;

/** The position. */
export interface ThreeInARowState {
  /** Whose turn it is. */
  toMove: Player;
  /** `null` while the game runs, then the side that won, or `'draw'`. */
  result: Player | 'draw' | null;
  /** The nine squares, row by row from the top left: whose mark is on each, or `null`. */
  cells: (Player | null)[];
}

/**
 * Every field of the position, and whether a player may see it. Nothing on the
 * grid is hidden, so every field is `true`, and the cartridge says
 * `perfectInformation: true`.
 */
export const SHOWN = { toMove: true, result: true, cells: true } as const satisfies Record<keyof ThreeInARowState, boolean>;

/** The position as a seat sees it: here, all of it. The board draws this. */
export type ThreeInARowView = Pick<
  ThreeInARowState,
  { [F in keyof typeof SHOWN]: (typeof SHOWN)[F] extends true ? F : never }[keyof typeof SHOWN]
>;

/** One move: the square to mark, 0 to 8, row by row from the top left. */
export interface ThreeInARowMove {
  cell: number;
}
