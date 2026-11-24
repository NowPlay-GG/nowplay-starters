/**
 * Counter's board: the count, whose turn it is, and a button for each move.
 *
 * The host sends a `view` whenever the position changes; the board draws it
 * and sends back a `move`. The board is never trusted: the platform checks
 * every move it sends, like any other player's.
 */
import { joinHost, type BoardResult, type FrameView } from '@nowplay/sdk';
import type { CounterMove, CounterView } from '../engine/src/engine/types';

/** The seat a side of the rules sits in, as `seatOf` in `cartridge.ts` maps it. */
const SEATS = ['P1', 'P2'] as const;

// The page is built once and updated in place, so a button keeps keyboard
// focus from one view to the next.
const board = document.getElementById('board') as HTMLElement;
const count = document.createElement('p');
count.className = 'count';
const status = document.createElement('p');
const buttons = ([1, 2] as const).map((add) => {
  const button = document.createElement('button');
  button.textContent = `Add ${add}`;
  button.addEventListener('click', () => host.move({ add } satisfies CounterMove));
  return button;
});
board.replaceChildren(count, status, ...buttons);

const host = joinHost({
  view(frame) {
    draw(frame.view as CounterView | null, frame);
    // Nothing animates, so every view is shown the moment it arrives.
    host.presenting(frame.seq, false);
    host.size(document.documentElement.scrollHeight);
  },
});

function draw(view: CounterView | null, frame: FrameView): void {
  const name = (side: 0 | 1) => frame.players.seats[SEATS[side]] ?? SEATS[side];
  count.textContent = view === null ? '' : String(view.n);
  status.textContent =
    view === null ? 'Waiting for the game.'
    : frame.result ? verdict(frame.result, frame, name)
    : view.result === null ? `${name(view.toMove)} to move. First to 20 wins.`
    // The position is over, but the host has not finished the game: its result may differ, so name no winner yet.
    : frame.status !== 'finished' ? 'Game over.'
    : view.result === 'draw' ? 'A draw.'
    : `${name(view.result)} wins.`;
  // Only the seat to move may press, and not while its last move is on its way.
  for (const button of buttons) button.disabled = view === null || !frame.interactive || frame.movePending || view.result !== null || !!frame.result;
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
