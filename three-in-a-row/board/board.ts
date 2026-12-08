/**
 * Three in a Row's board: the grid as nine buttons, and a line saying whose
 * turn it is.
 *
 * The host sends a `view` whenever the position changes; the board draws it
 * and sends back a `move`. The board is never trusted: the platform checks
 * every move it sends, like any other player's.
 */
import { joinHost, type BoardResult, type FrameView } from '@nowplay/sdk';
import { legalFromView } from '../engine/src/cartridge';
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
    : frame.result ? verdict(frame.result, frame, name)
    : view.result === null ? `${name(view.toMove)} to move.`
    // The position is over, but the host has not finished the game: its result may differ, so name no winner yet.
    : frame.status !== 'finished' ? 'Game over.'
    : view.result === 'draw' ? 'A draw.'
    : `${name(view.result)} wins.`;
  // A square can be pressed when the engine's `legalFromView` offers it to this seat and no move of theirs is on its way.
  const canMove = view !== null && frame.interactive && !frame.movePending && !frame.result;
  const offered = new Set(canMove && frame.seat !== null ? legalFromView(view, frame.seat).map((move) => move.cell) : []);
  squares.forEach((square, cell) => {
    const mark = view?.cells[cell] ?? null;
    square.textContent = mark === null ? '' : MARKS[mark];
    square.setAttribute('aria-label', `${SQUARES[cell]}: ${mark === null ? 'empty' : MARKS[mark]}`);
    square.disabled = !offered.has(cell);
  });
}

/**
 * Who won, as the platform recorded it. When a player leaves, a bot plays their
 * seat on, so the position can say one thing and the result another: the result
 * is the one the player's card shows.
 */
function verdict(result: BoardResult, frame: FrameView, name: (side: 0 | 1) => string): string {
  // A player who left a table that plays on is sent their own place alone.
  if (!SEATS.every((seat) => seat in result.places)) {
    const place = frame.seat === null ? undefined : result.places[frame.seat];
    return place ? `Your game is over: you finish ${PLACES[place - 1] ?? `in place ${place}`}.` : 'Your game is over.';
  }
  const winners = ([0, 1] as const).filter((side) => result.places[SEATS[side]] === 1);
  const left = result.left.map((seat) => frame.players.seats[seat] ?? seat);
  const line = winners.length === 1 ? `${name(winners[0])} wins.` : winners.length > 1 ? 'A draw.' : 'It counts for nobody.';
  return left.length > 0 ? `${line} ${left.join(' and ')} left.` : line;
}

const PLACES = ['first', 'second'];
