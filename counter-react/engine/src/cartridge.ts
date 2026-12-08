/**
 * Counter, as the platform asks for it: the required core of the cartridge
 * contract and nothing more. Everything left out (`evaluate`, `describeAction`,
 * a tutorial, a ladder) the platform answers for.
 */
import type { CartridgeDeclaration, SeatId } from '@nowplay/sdk';
import { applyMove, create, isOver, legalMoves } from './engine/rules';
import type { CounterMove, CounterState, Player } from './engine/types';

export const COUNTER_REACT_SEATS = ['P1', 'P2'] as const satisfies readonly SeatId[];
type Seat = (typeof COUNTER_REACT_SEATS)[number];

/** `Player` is the rules' word for a side; `SeatId` is the platform's. */
export const seatOf = (player: Player): Seat => COUNTER_REACT_SEATS[player];
export const playerOf = (seat: SeatId): Player => (seat === 'P1' ? 0 : 1);

export const counterCartridge: CartridgeDeclaration<CounterState, CounterMove, Seat> = {
  id: 'counter-react',
  rulesVersion: 1,
  rules: {
    create: (seed) => create(seed),
    applyAction: applyMove,
    legalActions: legalMoves,
    isTerminal: isOver,
    /** A win is 1 and a loss 0; a draw would be 0.5 each. */
    terminalValue: (state) =>
      state.result === null ? null : state.result === 'draw' ? { P1: 0.5, P2: 0.5 } : { P1: state.result === 0 ? 1 : 0, P2: state.result === 1 ? 1 : 0 },
    /** The stored move and back: a replay is the seed and these, so they round-trip exactly. */
    compactMoveToAction: (move) => ({ add: move.add === 2 ? 2 : 1 }),
    actionToCompactMove: (action, seat) => ({ s: seat, t: 'add', add: action.add }),
    actionToMovePayload: (action) => ({ ...action }),
  },
  seats: () => COUNTER_REACT_SEATS,
  seatToMove: (state) => seatOf(state.toMove),
  /** The scoreboard: 1 for the seat that brought the count to 20, 0 for the other and for both while it runs. */
  score: (state, seat) => (state.result === playerOf(seat) ? 1 : 0),
  /** No move is worth a number of its own. */
  valueOf: () => null,
  /** Nothing is hidden: every seat and spectator sees the whole position. */
  perfectInformation: true,
};

export default counterCartridge;
