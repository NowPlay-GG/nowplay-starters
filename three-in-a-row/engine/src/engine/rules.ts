/**
 * Three in a Row's rules, as pure functions over `ThreeInARowState`. Nothing
 * here knows about the platform: `cartridge.ts` puts these into the platform's
 * words.
 */
import type { Player, ThreeInARowMove, ThreeInARowState } from './types';

/** Every line of three: the rows, the columns and the two diagonals. */
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
] as const;

/**
 * The opening position: an empty grid, `P1` to mark first.
 *
 * Every game starts from the same grid, so this ignores the seed. That is
 * allowed for a game with no deal; a game that shuffles or rolls draws every
 * card and die from the seed instead.
 */
export function create(): ThreeInARowState {
  return { toMove: 0, result: null, cells: Array(9).fill(null) };
}

/** Every empty square, until the game is over; then nothing. */
export function legalMoves(state: ThreeInARowState): ThreeInARowMove[] {
  if (isOver(state)) return [];
  return state.cells.flatMap((mark, cell) => (mark === null ? [{ cell }] : []));
}

/** A new position, never a change to the one passed in. */
export function applyMove(state: ThreeInARowState, move: ThreeInARowMove): ThreeInARowState {
  const cells = state.cells.map((mark, i) => (i === move.cell ? state.toMove : mark));
  return { toMove: state.toMove === 0 ? 1 : 0, cells, result: resultOf(cells) };
}

/** Each move fills a square, so every line of play ends within nine moves. */
export function isOver(state: ThreeInARowState): boolean {
  return state.result !== null;
}

/** The empty squares that would complete a line for `player`: two or more is a fork. */
export function winningSquares(cells: (Player | null)[], player: Player): number[] {
  const squares = LINES.flatMap((line) => {
    const empty = line.filter((i) => cells[i] === null);
    return empty.length === 1 && line.every((i) => cells[i] === player || cells[i] === null) ? empty : [];
  });
  return [...new Set(squares)];
}

/** How many lines `player` could still complete: those the other side has not marked. */
export function openLines(cells: (Player | null)[], player: Player): number {
  return LINES.filter((line) => line.every((i) => cells[i] === null || cells[i] === player)).length;
}

/** Who has a line, `'draw'` on a full grid without one, or `null` while play goes on. */
function resultOf(cells: (Player | null)[]): ThreeInARowState['result'] {
  for (const [a, b, c] of LINES) {
    const mark = cells[a];
    if (mark !== null && mark === cells[b] && mark === cells[c]) return mark;
  }
  return cells.includes(null) ? null : 'draw';
}
