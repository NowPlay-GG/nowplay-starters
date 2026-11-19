/**
 * Three in a Row, as the platform asks for it: the required core of the
 * cartridge contract, and `describeAction`, the one optional member always
 * worth declaring.
 */
import type { CartridgeDeclaration, SeatId } from '@nowplay/sdk';
import { applyMove, create, isOver, legalMoves } from './engine/rules';
import type { Player, ThreeInARowMove, ThreeInARowState } from './engine/types';

export const THREE_IN_A_ROW_SEATS = ['P1', 'P2'] as const satisfies readonly SeatId[];
type Seat = (typeof THREE_IN_A_ROW_SEATS)[number];

/** `Player` is the rules' word for a side; `SeatId` is the platform's. */
export const seatOf = (player: Player): Seat => THREE_IN_A_ROW_SEATS[player];
export const playerOf = (seat: SeatId): Player => (seat === 'P1' ? 0 : 1);

/** Each square in words, row by row from the top left. */
const SQUARES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];

/** A finished game's result for one seat: 1 for a win, 0.5 for a draw, 0 for a loss. */
const resultFor = (state: ThreeInARowState, seat: Seat): number =>
  state.result === 'draw' ? 0.5 : state.result === playerOf(seat) ? 1 : 0;

export const threeInARowCartridge: CartridgeDeclaration<ThreeInARowState, ThreeInARowMove, Seat> = {
  id: 'three-in-a-row',
  rulesVersion: 1,
  rules: {
    create: () => create(),
    applyAction: applyMove,
    legalActions: legalMoves,
    isTerminal: isOver,
    /** Each seat's result, summing to 1, once the game is over. */
    terminalValue: (state) => (isOver(state) ? { P1: resultFor(state, 'P1'), P2: resultFor(state, 'P2') } : null),
    /** The stored move and back: a replay is the seed and these, so they round-trip exactly. */
    compactMoveToAction: (move) => ({ cell: Number(move.cell) }),
    actionToCompactMove: (action, seat) => ({ s: seat, t: 'mark', cell: action.cell }),
    actionToMovePayload: (action) => ({ ...action }),
    /** The line in the move log. */
    describeAction: (action, actor) => `${actor} takes the ${SQUARES[action.cell]}`,
  },
  seats: () => THREE_IN_A_ROW_SEATS,
  seatToMove: (state) => seatOf(state.toMove),
  /** The scoreboard: the seat's result, and 0 for both while the game runs. */
  score: resultFor,
  /** No move is worth a number of its own. */
  valueOf: () => null,
  /** Nothing is hidden: every seat and spectator sees the whole grid. */
  perfectInformation: true,
};

export default threeInARowCartridge;
