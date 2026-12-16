/**
 * Hearts' rules. This file is the game.
 *
 * Pure functions over `HeartsState`: no platform import but the seeded
 * generator, no storage, no clock, no randomness not derived from the seed.
 *
 * The game, as played here:
 * - four seats, 13 cards each; every hand starts with a pass of three cards
 *   left, then right, then across, then no pass, and round again;
 * - the two of clubs leads the first trick; follow suit if you can;
 * - no heart and no queen of spades on the first trick; a hand of nothing
 *   but hearts and the queen plays a heart;
 * - hearts cannot be led until one has been discarded on a trick of another
 *   suit (or you hold only hearts);
 * - each heart taken is 1 point, the queen of spades 13; take all 26 and you
 *   score 0 and everyone else 26;
 * - when anyone reaches 100 at the end of a hand, the lowest score wins;
 *   under `single_hand` the game is that one hand, and its fewest points win.
 *
 * Hearts is played many ways; that list is the one way this plays it.
 *
 * The pass is simultaneous: each seat commits its three cards as one move, in
 * any order, sealed from the others, and the cards change hands when the last
 * seat commits. The position it resolves to does not depend on the order.
 */
import { deriveSeed, rngFor, shuffleArray, type Seed } from '@nowplay/sdk';
import { PLAYERS, type Card, type HeartsMove, type HeartsState, type Play, type Player, type Variant } from './types';

export const RANKS = '23456789TJQKA';
export const SUITS = 'CDSH';
export const DECK: readonly Card[] = [...SUITS].flatMap((s) => [...RANKS].map((r) => r + s));

export const TWO_OF_CLUBS = '2C';
export const QUEEN_OF_SPADES = 'QS';
export const GAME_TO = 100;
export const PASS_SIZE = 3;

export const suitOf = (c: Card): string => c[1];
export const rankOf = (c: Card): number => RANKS.indexOf(c[0]);
export const pointsOf = (c: Card): number => (c === QUEEN_OF_SPADES ? 13 : suitOf(c) === 'H' ? 1 : 0);

/** Each card's place in `DECK`, which is already in `compareCards`' order: a sort is the hottest thing a sampler does. */
const DECK_ORDER = new Map(DECK.map((c, i) => [c, i]));

/** Clubs, diamonds, spades, hearts; low to high within each. */
export const compareCards = (a: Card, b: Card): number => DECK_ORDER.get(a)! - DECK_ORDER.get(b)!;

/** How many seats round the table this hand passes: left 1, right 3, across 2, or no pass. */
export function passOffset(handNo: number): 0 | 1 | 2 | 3 {
  return ([1, 3, 2, 0] as const)[handNo % 4];
}

export const nextSeat = (p: Player, by = 1): Player => ((p + by) % 4) as Player;

/** The seat holding a card. */
function holderOf(hands: Card[][], card: Card): Player {
  return PLAYERS.find((p) => hands[p].includes(card))!;
}

/** Deal hand `handNo` of the game from `seed`, and set up its pass (or its first lead). */
function deal(seed: Seed, variant: Variant, handNo: number, scores: number[], lastHand: HeartsState['lastHand']): HeartsState {
  const deck = shuffleArray([...DECK], rngFor(deriveSeed(seed, `hand:${handNo}`)));
  const hands = PLAYERS.map((p) => deck.slice(p * 13, p * 13 + 13).sort(compareCards));
  const passing = passOffset(handNo) !== 0;
  return {
    toMove: passing ? 0 : holderOf(hands, TWO_OF_CLUBS),
    result: null,
    seed,
    variant,
    handNo,
    phase: passing ? 'pass' : 'play',
    hands,
    passing: PLAYERS.map(() => []),
    exchanged: null,
    trick: [],
    lastTrick: null,
    trickNo: 0,
    heartsBroken: false,
    taken: [0, 0, 0, 0],
    voids: PLAYERS.map(() => [false, false, false, false]),
    scores: [...scores],
    lastHand,
  };
}

/**
 * Deal a position from a seed. Every hand of the game is dealt from its own
 * seed derived from this one, so the same seed deals the same game.
 */
export function create(seed: Seed, variant?: Variant | null): HeartsState {
  // `??`, not a default parameter, which replaces `undefined` and not the `null` a caller may pass for "none".
  const rules = variant ?? 'match';
  if (rules !== 'match' && rules !== 'single_hand') throw new Error(`no Hearts rule set ${JSON.stringify(variant)}`);
  return deal(seed, rules, 0, [0, 0, 0, 0], null);
}

/** The cards `hand` may play to `state`'s trick. */
export function playableCards(state: HeartsState, hand: Card[]): Card[] {
  const { trick, trickNo, heartsBroken } = state;
  if (trick.length === 0) {
    if (trickNo === 0) return hand.includes(TWO_OF_CLUBS) ? [TWO_OF_CLUBS] : [...hand];
    if (heartsBroken) return [...hand];
    const nonHearts = hand.filter((c) => suitOf(c) !== 'H');
    return nonHearts.length > 0 ? nonHearts : [...hand];
  }
  const led = suitOf(trick[0].c);
  const following = hand.filter((c) => suitOf(c) === led);
  if (following.length > 0) return following;
  if (trickNo === 0) {
    const clean = hand.filter((c) => pointsOf(c) === 0);
    if (clean.length > 0) return clean;
    const hearts = hand.filter((c) => suitOf(c) === 'H');
    if (hearts.length > 0) return hearts;
  }
  return [...hand];
}

/** Every pass a hand can make: each three of its cards, in deck order. 286 from thirteen. */
export function passOptions(hand: Card[]): HeartsMove[] {
  const out: HeartsMove[] = [];
  for (let i = 0; i < hand.length; i++)
    for (let j = i + 1; j < hand.length; j++)
      for (let k = j + 1; k < hand.length; k++) out.push({ k: 'pass', cards: [hand[i], hand[j], hand[k]] });
  return out;
}

/** The seats still to commit their pass, in seat order: none outside the pass. */
export function passersLeft(state: HeartsState): Player[] {
  if (state.result !== null || state.phase !== 'pass') return [];
  return PLAYERS.filter((p) => state.passing[p].length === 0);
}

/**
 * Every move that is legal in this position, and none when the game is over.
 * In the pass, the moves of `toMove`, the first seat still to commit; any seat
 * still to commit may commit first (`passersLeft`).
 */
export function legalMoves(state: HeartsState): HeartsMove[] {
  if (state.result !== null) return [];
  const hand = state.hands[state.toMove];
  if (state.phase === 'pass') return passOptions(hand);
  return playableCards(state, hand).map((c) => ({ k: 'play', c }));
}

/** Who takes a full trick: the highest card of the suit led. */
export function trickWinner(plays: Play[]): Player {
  const led = suitOf(plays[0].c);
  let best = plays[0];
  for (const play of plays) if (suitOf(play.c) === led && rankOf(play.c) > rankOf(best.c)) best = play;
  return best.p;
}

/** What each seat scores for a hand in which it took `taken`, and who shot the moon. */
export function handPoints(taken: number[]): { points: number[]; moon: Player | null } {
  const moon = PLAYERS.find((p) => taken[p] === 26) ?? null;
  if (moon === null) return { points: [...taken], moon };
  return { points: PLAYERS.map((p) => (p === moon ? 0 : 26)), moon };
}

/** The winner on `scores`, or `'draw'` when the lowest is shared. */
function winnerOf(scores: number[]): Player | 'draw' {
  const low = Math.min(...scores);
  const lowest = PLAYERS.filter((p) => scores[p] === low);
  return lowest.length === 1 ? lowest[0] : 'draw';
}

function illegal(state: HeartsState, move: unknown): never {
  throw new Error(`illegal move ${JSON.stringify(move)} for seat ${state.toMove} in the ${state.phase} phase`);
}

/** Apply one move and return the new position. Never changes `state`. */
export function applyMove(state: HeartsState, move: HeartsMove): HeartsState {
  if (state.result !== null || move === null || typeof move !== 'object') illegal(state, move);
  if (move.k === 'pass') return pass(state, move.cards);
  if (move.k !== 'play' || !legalMoves(state).some((m) => m.k === 'play' && m.c === move.c)) illegal(state, move);
  return play(state, move.c);
}

/**
 * A seat commits its pass: three distinct cards from its own hand, by any seat
 * still to commit. The cards say whose pass it is.
 */
function pass(state: HeartsState, cards: Card[]): HeartsState {
  const me = passersLeft(state).find((p) => state.hands[p].includes(cards?.[0]));
  const valid =
    me !== undefined && Array.isArray(cards) && cards.length === PASS_SIZE && new Set(cards).size === PASS_SIZE &&
    cards.every((c) => state.hands[me].includes(c));
  if (!valid) illegal(state, { k: 'pass', cards });
  const hands = state.hands.map((h, p) => (p === me ? h.filter((c) => !cards.includes(c)) : h));
  const passing = state.passing.map((h, p) => (p === me ? [...cards].sort(compareCards) : h));
  const left = passersLeft({ ...state, passing });
  if (left.length > 0) return { ...state, hands, passing, toMove: left[0] };

  // The last seat has committed: the pass resolves.
  const offset = passOffset(state.handNo);
  const from = (p: Player): Player => nextSeat(p, 4 - offset);
  const dealt = PLAYERS.map((p) => [...hands[p], ...passing[from(p)]].sort(compareCards));
  return {
    ...state,
    hands: dealt,
    passing: PLAYERS.map(() => []),
    exchanged: PLAYERS.map((p) => ({ gave: [...passing[p]], got: [...passing[from(p)]] })),
    phase: 'play',
    toMove: holderOf(dealt, TWO_OF_CLUBS),
  };
}

/**
 * The suits the mover shows it holds none of by playing `card`, which every
 * seat can work out from the rules:
 * - failing to follow: none of the suit led;
 * - leading a heart before hearts are broken: nothing but hearts;
 * - a heart on the first trick: nothing but hearts and the queen of spades,
 *   so no clubs and no diamonds.
 */
function shownOut(state: HeartsState, card: Card): string {
  const suit = suitOf(card);
  if (state.trick.length === 0) return suit === 'H' && !state.heartsBroken ? 'CDS' : '';
  const led = suitOf(state.trick[0].c);
  if (suit === led) return '';
  return state.trickNo === 0 && suit === 'H' ? 'CD' : led;
}

function play(state: HeartsState, card: Card): HeartsState {
  const me = state.toMove;
  const hands = state.hands.map((h, p) => (p === me ? h.filter((c) => c !== card) : h));
  const trick = [...state.trick, { p: me, c: card }];
  // Broken by a heart discarded on another suit, not by one led or followed (#breaking-hearts).
  const heartsBroken = state.heartsBroken || (suitOf(card) === 'H' && suitOf(trick[0].c) !== 'H');
  const out = shownOut(state, card);
  const voids = state.voids.map((v, p) => (p === me ? v.map((x, i) => x || out.includes(SUITS[i])) : v));
  if (trick.length < 4) return { ...state, hands, trick, heartsBroken, voids, lastTrick: null, toMove: nextSeat(me) };

  const winner = trickWinner(trick);
  const taken = state.taken.map((t, p) => (p === winner ? t + trick.reduce((n, pl) => n + pointsOf(pl.c), 0) : t));
  const trickNo = state.trickNo + 1;
  const lastTrick = { plays: trick, winner };
  if (trickNo < 13) {
    return { ...state, hands, trick: [], lastTrick, trickNo, heartsBroken, voids, taken, toMove: winner };
  }

  // The hand is over: score it, and end the game or deal the next.
  const lastHand = handPoints(taken);
  const scores = state.scores.map((s, p) => s + lastHand.points[p]);
  if (state.variant === 'single_hand' || scores.some((s) => s >= GAME_TO)) {
    return { ...state, hands, trick: [], lastTrick, trickNo, heartsBroken, voids, taken, scores, lastHand, result: winnerOf(scores) };
  }
  return { ...deal(state.seed, state.variant, state.handNo + 1, scores, lastHand), lastTrick };
}

/** Whether the game is over. Every hand adds at least 26 points, so some seat reaches 100 within 16 hands. */
export function isOver(state: HeartsState): boolean {
  return state.result !== null;
}
