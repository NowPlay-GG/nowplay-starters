/**
 * Hearts, as the platform asks for it: the cartridge contract
 * (`CartridgeDeclaration` in `@nowplay/sdk`).
 *
 * `engine/src/engine/` is the game; this file is the game spoken in the
 * platform's words.
 */
import { exp, sameValue, type ActionValue, type CartridgeDeclaration, type CompactMove } from '@nowplay/sdk';
import { applyMove, create, DECK, isOver, legalMoves, nextSeat, passersLeft, passOffset, passOptions, pointsOf, QUEEN_OF_SPADES, rankOf, SUITS, suitOf, trickWinner, compareCards } from './engine/rules';
import { PLAYERS, SHOWN, type Card, type HeartsMove, type HeartsState, type HeartsView, type Player, type Variant } from './engine/types';
import { HEARTS_FEATS } from './feats';
import { HEARTS_LADDER } from './ladder';
import { HEARTS_TUTORIAL } from './tutorial';
import { HEARTS_SEATS, playerOf, seatOf, type Seat } from './seats';
import { variants } from './variants';

export { HEARTS_SEATS, playerOf, seatOf };

const RANK_WORD: Record<string, string> = {
  '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight',
  '9': 'nine', T: 'ten', J: 'jack', Q: 'queen', K: 'king', A: 'ace',
};
const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' };
export const cardWords = (c: Card): string => `${RANK_WORD[c[0]]} of ${SUIT_WORD[c[1]]}`;

/** A deep copy of a JSON value. */
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The seats sharing the lowest score: the winners, one or more. */
function lowest(scores: number[]): Player[] {
  const low = Math.min(...scores);
  return PLAYERS.filter((p) => scores[p] === low);
}

/**
 * Roughly the points a hand will take, from its cards alone: high cards win
 * tricks, and the queen of spades is thirteen points looking for a trick.
 * A known limit: a flat weight per rank. Void-building and spade length would
 * make the bot's pass better than "pass high".
 */
const handRisk = (hand: Card[]): number =>
  hand.reduce((n, c) => n + rankOf(c) / 6, 0) + (hand.includes(QUEEN_OF_SPADES) ? 6 : 0);

/** A card's share of the deck's risk: what a hand of unknown cards is expected to carry, card for card. */
const CARD_RISK = handRisk([...DECK]) / DECK.length;

/**
 * How much more a hand is likely to take than an average one of its size.
 * The four seats' excesses add to zero over a full deal, so counting each
 * seat's own keeps the table centred.
 */
const handExcess = (hand: Card[]): number => handRisk(hand) - hand.length * CARD_RISK;

/** Two spellings of a pass are one move when they name the same three cards, in any order. */
const inOrder = (move: HeartsMove): unknown =>
  move?.k === 'pass' && Array.isArray(move.cards) ? { ...move, cards: [...move.cards].sort() } : move;

/**
 * Two passes that cannot be one move: different lengths, or a card in one the
 * other lacks. Told without sorting or copying, because a pass position offers
 * 286 passes and a payload is read back against each; most pairs
 * differ at their first card.
 */
const differentPasses = (a: HeartsMove, b: HeartsMove): boolean =>
  a?.k === 'pass' &&
  b?.k === 'pass' &&
  Array.isArray(a.cards) &&
  Array.isArray(b.cards) &&
  (a.cards.length !== b.cards.length || a.cards.some((c) => !b.cards.includes(c)));

/** A fresh 128-bit seed from `rng`, for a sample's future deals. */
function wideSeedFrom(rng: () => number): `x${string}` {
  let hex = '';
  for (let i = 0; i < 4; i++) hex += Math.floor(rng() * 0x100000000).toString(16).padStart(8, '0');
  return `x${hex}`;
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** What `seat` may see of the position. An allowlist: a field is served only when `SHOWN` says so. */
function view(state: HeartsState, seat: Seat | null): HeartsView {
  const shown = Object.fromEntries(
    Object.entries(state).filter(([field]) => SHOWN[field as keyof HeartsState] === true),
  ) as Omit<HeartsView, 'handCounts' | 'passCounts' | 'hand' | 'myPassing' | 'myExchange'>;
  const me = seat === null ? null : playerOf(seat);
  return {
    ...shown,
    handCounts: state.hands.map((h) => h.length),
    passCounts: state.passing.map((h) => h.length),
    hand: me === null ? null : [...state.hands[me]],
    myPassing: me === null ? null : [...state.passing[me]],
    myExchange: me === null || state.exchanged === null ? null : clone(state.exchanged[me]),
  };
}

/**
 * A position `seat` cannot tell from the real one: the other seats' cards
 * dealt again from the cards it has not seen, keeping what it knows (how many
 * each holds, the suits each has shown out of, the cards it passed and where
 * they went) and a fresh seed for the hands still to come.
 */
function sample(state: HeartsState, seat: Seat, rng: () => number): HeartsState {
  const me = playerOf(seat);
  const others = PLAYERS.filter((p) => p !== me);
  const unseen = others.flatMap((p) => [...state.hands[p], ...state.passing[p]]).sort(compareCards);
  const need = PLAYERS.map((p) => (p === me ? 0 : state.hands[p].length + state.passing[p].length));

  // The cards this seat passed, not played since, are still with the seat it passed them to.
  const fixed: Card[][] = PLAYERS.map(() => []);
  if (state.exchanged !== null) {
    const to = nextSeat(me, passOffset(state.handNo));
    for (const c of state.exchanged[me].gave) if (unseen.includes(c)) fixed[to].push(c);
  }
  // Before the first lead, the two of clubs is with the seat to lead it.
  if (state.phase === 'play' && state.trickNo === 0 && state.trick.length === 0 && unseen.includes('2C') && !fixed.some((f) => f.includes('2C'))) {
    fixed[state.toMove].push('2C');
  }
  const free = unseen.filter((c) => !fixed.some((f) => f.includes(c)));

  const tryDeal = (respectVoids: boolean): Card[][] | null => {
    const got = fixed.map((f) => [...f]);
    for (const c of shuffled(free, rng)) {
      const s = SUITS.indexOf(suitOf(c));
      const room = others.filter((p) => got[p].length < need[p] && (!respectVoids || !state.voids[p][s]));
      if (room.length === 0) return null;
      got[room[Math.floor(rng() * room.length)]].push(c);
    }
    return got;
  };
  let dealt: Card[][] | null = null;
  for (let i = 0; i < 40 && dealt === null; i++) dealt = tryDeal(true);
  dealt ??= tryDeal(false)!;

  const hands = PLAYERS.map((p) => (p === me ? [...state.hands[p]] : []));
  const passing = PLAYERS.map((p) => (p === me ? [...state.passing[p]] : []));
  for (const p of others) {
    const cards = shuffled(dealt[p], rng);
    passing[p] = cards.slice(0, state.passing[p].length);
    hands[p] = cards.slice(state.passing[p].length).sort(compareCards);
  }
  const exchanged =
    state.exchanged === null
      ? null
      : PLAYERS.map((p) => (p === me ? clone(state.exchanged![me]) : { gave: [], got: [] }));
  // Only what is kept is copied: the hands, the passes and the exchange are dealt above.
  return { ...clone({ ...state, hands: [], passing: [], exchanged: null }), seed: wideSeedFrom(rng), hands, passing, exchanged };
}

export const heartsCartridge: CartridgeDeclaration<HeartsState, HeartsMove, Seat, Variant, HeartsView> = {
  id: 'hearts',
  rulesVersion: 1,

  variants,
  shortForm: 'single_hand',

  feats: HEARTS_FEATS,
  tutorial: HEARTS_TUTORIAL,
  ladder: HEARTS_LADDER,

  rules: {
    create: (seed, options) => create(seed, options?.variant),
    applyAction: applyMove,
    legalActions: legalMoves,
    isTerminal: isOver,
    /** Several hands to 100: at most 16 hands of 56 plies (four passes, 52 cards). */
    maxPlies: 1200,

    /** The lowest score wins; seats that share it share the win. */
    terminalValue(state) {
      if (!isOver(state)) return null;
      const winners = lowest(state.scores);
      return Object.fromEntries(HEARTS_SEATS.map((s, p) => [s, winners.includes(p as Player) ? 1 / winners.length : 0]));
    },

    compactMoveToAction(move) {
      if (move.t === 'play' && typeof move.c === 'string') return { k: 'play', c: move.c };
      if (move.t === 'pass' && Array.isArray(move.c) && move.c.every((c) => typeof c === 'string')) {
        return { k: 'pass', cards: [...move.c] };
      }
      throw new Error(`not a Hearts move: ${JSON.stringify(move)}`);
    },
    actionToCompactMove(action, seat): CompactMove {
      return { s: seat, t: action.k, c: action.k === 'pass' ? [...action.cards] : action.c };
    },
    actionToMovePayload: (action) => ({ ...action }),

    describeAction(action, actor) {
      if (action.k === 'play') return `${actor} played the ${cardWords(action.c)}`;
      const words = action.cards.map(cardWords);
      return `${actor} passed the ${words.slice(0, -1).join(', ')} and the ${words[words.length - 1]}`;
    },
  },

  seats: () => HEARTS_SEATS,
  seatToMove: (state) => seatOf(state.toMove),

  /**
   * Item 23: the pass. Every seat still to commit chooses at once, `toMove`
   * (the first of them) first, and each commit is sealed until the last.
   */
  simultaneous: (state) => passersLeft(state).map((p) => ({ seat: seatOf(p), actions: passOptions(state.hands[p]) })),

  /**
   * Higher is better (item 4): the seat's penalty points, the running total
   * plus what it has taken this hand, negated. The table is shown the points
   * themselves, as `scores` and `taken` in the view.
   */
  score(state, seat) {
    const p = playerOf(seat);
    return -(state.scores[p] + (isOver(state) ? 0 : state.taken[p]));
  },

  /** Item 25: the penalty points `score` negates, as the table counts them: "43 points". */
  formatScore(score) {
    const points = -score;
    return `${points} ${points === 1 ? 'point' : 'points'}`;
  },

  /** Item 26: `score` is minus the points taken, and the moon adds to the others, so no seat ends above 0. */
  scoreCeiling: 0,

  /**
   * The points a card takes, when it completes a trick the mover wins, as a
   * loss: `score` falls by that much, and the table shows "-13", not "+13".
   * Read from the table alone.
   */
  valueOf(before, action, seat): ActionValue | null {
    if (action.k !== 'play' || seatOf(before.toMove) !== seat || before.trick.length !== 3) return null;
    const plays = [...before.trick, { p: before.toMove, c: action.c }];
    if (trickWinner(plays) !== before.toMove) return null;
    const points = plays.reduce((n, pl) => n + pointsOf(pl.c), 0);
    return points === 0 ? null : { points: -points, note: 'you take the trick' };
  },

  sameAction: (a, b) => !differentPasses(a, b) && sameValue(inOrder(a), inOrder(b)),

  /**
   * How well `seat` stands, in [0, 1]: its total against the table's, this
   * hand's points included, and what its own hand is likely to take beyond an
   * average one. The result itself once the game is over.
   *
   * The hand is what judges a pass. A pass is one move of 286, so the rollout
   * bot's budget gives each candidate one ply and judges it here, before the
   * cards change hands, or just after when its seat commits last. Without the
   * hand every pass is level and the bot passes at random
   * (NowPlay's bot measurement prices that). It counts through the play as well,
   * shrinking with the hand, so the bar does not jump when the pass resolves.
   */
  evaluate(state, seat) {
    const p = playerOf(seat);
    if (isOver(state)) {
      const winners = lowest(state.scores);
      return winners.includes(p) ? 1 / winners.length : 0;
    }
    const total = PLAYERS.map((q) => state.scores[q] + state.taken[q]);
    total[p] += handExcess(state.hands[p]);
    const others = (total.reduce((a, b) => a + b, 0) - total[p]) / 3;
    return 1 / (1 + exp((total[p] - others) / 15));
  },

  getStateForSeat: view,
  sample,

  /** The cards passed are sealed; every card played is seen by the whole table. */
  publicAction: (action) => (action.k === 'play' ? action : null),

  /**
   * Every card of every hand is played face up before the hand is scored, so
   * a game played to its end has shown every deal. One cut short has not.
   */
  revealedInFull(positions, finished) {
    if (positions.length === 0) return true;
    return finished && isOver(positions[positions.length - 1]);
  },
};

export default heartsCartridge;
