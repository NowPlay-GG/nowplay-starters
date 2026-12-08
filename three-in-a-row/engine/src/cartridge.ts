/**
 * Three in a Row, as the platform asks for it: the required core of the
 * cartridge contract, `describeAction`, the one optional member always worth
 * declaring, and what a ladder asks for: `evaluate`, a ceiling, the rungs and
 * a feat.
 */
import type { CartridgeDeclaration, FeatDetector, LadderStep, SeatId } from '@nowplay/sdk';
import { applyMove, create, isOver, legalMoves, openLines, winningSquares } from './engine/rules';
import type { Player, ThreeInARowMove, ThreeInARowState, ThreeInARowView } from './engine/types';

export const THREE_IN_A_ROW_SEATS = ['P1', 'P2'] as const satisfies readonly SeatId[];
type Seat = (typeof THREE_IN_A_ROW_SEATS)[number];

/** `Player` is the rules' word for a side; `SeatId` is the platform's. */
export const seatOf = (player: Player): Seat => THREE_IN_A_ROW_SEATS[player];
export const playerOf = (seat: SeatId): Player => (seat === 'P1' ? 0 : 1);
const otherOf = (player: Player): Player => (player === 0 ? 1 : 0);

/**
 * The squares `seat` may mark, from what it sees: every empty one on its turn,
 * none otherwise. The board imports this to know which squares to offer, and
 * `validate` checks it against the rules at every position it plays through.
 */
export const legalFromView = (view: ThreeInARowView, seat: SeatId): ThreeInARowMove[] =>
  view.toMove === playerOf(seat) ? legalMoves(view) : [];

/** Each square in words, row by row from the top left. */
const SQUARES = ['top left', 'top middle', 'top right', 'middle left', 'centre', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];

/** A finished game's result for one seat: 1 for a win, 0.5 for a draw, 0 for a loss. */
const resultFor = (state: ThreeInARowState, seat: Seat): number =>
  state.result === 'draw' ? 0.5 : state.result === playerOf(seat) ? 1 : 0;

/**
 * The seat's chance of winning, roughly. The house plays one move deep on it,
 * for the daily, the ladder and par, so it has to see what one move decides:
 * the side to move with a square that wins takes it, and a side left with two
 * such squares (a fork) wins next move, since only one can be blocked.
 * Otherwise the side with more lines still open to it is ahead.
 */
function evaluate(state: ThreeInARowState, seat: Seat): number {
  if (isOver(state)) return resultFor(state, seat);
  const me = playerOf(seat);
  const toMove = state.toMove;
  const waiting = otherOf(toMove);
  if (winningSquares(state.cells, toMove).length > 0) return toMove === me ? 0.9 : 0.1;
  if (winningSquares(state.cells, waiting).length > 1) return waiting === me ? 0.85 : 0.15;
  return 0.5 + (openLines(state.cells, me) - openLines(state.cells, otherOf(me))) / 40;
}

/** Two squares that each win, left by your own move: the other side can block only one. */
export const fork: FeatDetector<ThreeInARowState, ThreeInARowMove, Seat> = {
  id: 'fork',
  name: 'Fork',
  description: 'Made two lines at once, each one square from winning.',
  detect: (before, _action, after, seat) =>
    before.toMove === playerOf(seat) && !isOver(after) && winningSquares(after.cells, playerOf(seat)).length > 1,
};

/**
 * Every game starts from the same grid, so the rungs differ by their star
 * curves alone. Par is the house against itself: a draw, 0.5. So on Pip a loss
 * earns a star, on Ada a loss earns none, and on Max a draw earns one. Three
 * stars is a win on every rung, which against the house takes a fork.
 */
export const THREE_IN_A_ROW_LADDER: readonly LadderStep[] = [
  { id: 'pip', opponent: 'Pip', seed: 1, rules: undefined, stars: { one: -0.5, two: 0, three: 0.5 } },
  { id: 'ada', opponent: 'Ada', seed: 2, rules: undefined, stars: { one: -0.25, two: 0, three: 0.5 } },
  { id: 'max', opponent: 'Max', seed: 3, rules: undefined, stars: { one: 0, two: 0.25, three: 0.5 } },
];

export const threeInARowCartridge: CartridgeDeclaration<ThreeInARowState, ThreeInARowMove, Seat> = {
  id: 'three-in-a-row',
  /** 2: `evaluate` arrived, so the house plays, and par is, different. */
  rulesVersion: 2,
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
    /** The line in the move log. Past tense, so it reads for "You" and "Rollout bot" alike. */
    describeAction: (action, actor) => `${actor} took the ${SQUARES[action.cell]}`,
  },
  seats: () => THREE_IN_A_ROW_SEATS,
  seatToMove: (state) => seatOf(state.toMove),
  /** The scoreboard: the seat's result, and 0 for both while the game runs. */
  score: resultFor,
  /** A win is the best a game can end on, so no star line may ask for more. */
  scoreCeiling: 1,
  evaluate,
  /** No move is worth a number of its own. */
  valueOf: () => null,
  /** Nothing is hidden: every seat and spectator sees the whole grid. */
  perfectInformation: true,
  legalFromView,
  feats: [fork],
  ladder: THREE_IN_A_ROW_LADDER,
};

export default threeInARowCartridge;
