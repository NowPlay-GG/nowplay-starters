/**
 * Three in a Row's board: the grid as nine buttons, and a line saying whose
 * turn it is.
 *
 * The host sends a `view` whenever the position changes; the board draws it
 * and sends back a `move`. The board is never trusted: the platform checks
 * every move it sends, like any other player's.
 */
import { joinHost, type FrameView } from '@nowplay/sdk';
import type { ThreeInARowMove, ThreeInARowView } from '../engine/src/engine/types';

/** The seat a side of the rules sits in, as `seatOf` in `cartridge.ts` maps it. */
const SEATS = ['P1', 'P2'] as const;
const MARKS = ['X', 'O'] as const;
const SQUARES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];

// The page is built once and updated in place, so a square keeps keyboard
// focus from one view to the next.
const board = document.getElementById('board') as HTMLElement;
const status = document.createElement('p');
const grid = document.createElement('div');
grid.className = 'grid';
const squares = SQUARES.map((_, cell) => {
  const square = document.createElement('button');
  square.addEventListener('click', () => host.move({ cell } satisfies ThreeInARowMove));
  return square;
});
grid.append(...squares);
board.replaceChildren(status, grid);

const host = joinHost({
  view(frame) {
    draw(frame.view as ThreeInARowView | null, frame);
    // Nothing animates, so every view is shown the moment it arrives.
    host.presenting(frame.seq, false);
    host.size(document.documentElement.scrollHeight);
  },
});

function draw(view: ThreeInARowView | null, frame: FrameView): void {
  const name = (side: 0 | 1) => `${frame.players.seats[SEATS[side]] ?? SEATS[side]} (${MARKS[side]})`;
  status.textContent =
    view === null ? 'Waiting for the game.'
    : view.result === null ? `${name(view.toMove)} to move.`
    : view.result === 'draw' ? 'A draw.'
    : `${name(view.result)} wins.`;
  // A square can be pressed by the seat to move, while it is empty and no move of theirs is on its way.
  const canMove = view !== null && frame.interactive && !frame.movePending && view.result === null;
  squares.forEach((square, cell) => {
    const mark = view?.cells[cell] ?? null;
    square.textContent = mark === null ? '' : MARKS[mark];
    square.setAttribute('aria-label', `${SQUARES[cell]}: ${mark === null ? 'empty' : MARKS[mark]}`);
    square.disabled = !canMove || mark !== null;
  });
}
