/**
 * Hearts' position and its move: the two types everything else here is
 * written against.
 *
 * Both are **JSON round-trippable**: plain objects, arrays, strings and
 * numbers, so the platform can store the position between moves and read it back.
 */
import type { Seed } from '@nowplay/sdk/utils/prng';

/** A seat at the table, clockwise: 0 is P1, 1 is to its left, and so on. */
export type Player = 0 | 1 | 2 | 3;
export const PLAYERS: readonly Player[] = [0, 1, 2, 3];

/** A card as two characters: rank (`23456789TJQKA`) then suit (`CDSH`). `QS`, `TH`, `2C`. */
export type Card = string;

export type Phase = 'pass' | 'play';

/**
 * The rule set: the game to 100 (`match`, the default), or one hand of it
 * (`single_hand`), which ends when that hand is scored.
 */
export type Variant = 'match' | 'single_hand';

/** One card played to a trick, and by whom. */
export interface Play {
  p: Player;
  c: Card;
}

/** A finished trick, kept so the board can show where the cards went. */
export interface DoneTrick {
  plays: Play[];
  winner: Player;
}

/** The position. */
export interface HeartsState {
  /**
   * Whose turn it is. In the pass phase every seat chooses at once, and this is
   * the first seat, in seat order, that has not committed yet.
   */
  toMove: Player;
  /**
   * `null` while the game is running, the winning seat when it is over, and
   * `'draw'` when two or more seats share the lowest score.
   */
  result: Player | 'draw' | null;
  /** Hidden: every later hand is dealt from it (`deriveSeed(seed, 'hand:<n>')`). */
  seed: Seed;
  /** The rule set this game is played under. */
  variant: Variant;
  /** Which hand of the game this is, from 0. Its remainder by 4 is the pass direction. */
  handNo: number;
  phase: Phase;
  /** Hidden: each seat's cards. A seat sees its own. */
  hands: Card[][];
  /** Hidden: the three cards each seat has committed to pass, empty until it commits. */
  passing: Card[][];
  /** Hidden: what each seat passed and received this hand. Its own seat sees its part. */
  exchanged: { gave: Card[]; got: Card[] }[] | null;
  /** The trick on the table, in the order it was played. */
  trick: Play[];
  /** The last trick taken, until the next card is played. */
  lastTrick: DoneTrick | null;
  /** Tricks completed this hand, 0 to 13. */
  trickNo: number;
  heartsBroken: boolean;
  /** Penalty points each seat has taken so far this hand. */
  taken: number[];
  /** `voids[p][s]`: seat p has shown it holds no card of suit s (`CDSH` order). */
  voids: boolean[][];
  /** Running totals, before this hand. */
  scores: number[];
  /** What each seat scored on the last completed hand, and who shot the moon. */
  lastHand: { points: number[]; moon: Player | null } | null;
}

/**
 * Every field of the position, and whether every seat and spectator may see it.
 * A seat's own part of a hidden field is added to the view by name.
 */
export const SHOWN = {
  toMove: true,
  result: true,
  seed: false,
  variant: true,
  handNo: true,
  phase: true,
  hands: false,
  passing: false,
  exchanged: false,
  trick: true,
  lastTrick: true,
  trickNo: true,
  heartsBroken: true,
  taken: true,
  voids: true,
  scores: true,
  lastHand: true,
} as const satisfies Record<keyof HeartsState, boolean>;

type Public = Pick<HeartsState, { [F in keyof typeof SHOWN]: (typeof SHOWN)[F] extends true ? F : never }[keyof typeof SHOWN]>;

/** The position as a seat or a spectator is served it. */
export type HeartsView = Public & {
  /** How many cards each seat holds. */
  handCounts: number[];
  /** How many cards each seat has committed to pass: 0 until it commits, then 3. */
  passCounts: number[];
  /** This seat's hand; `null` for a spectator. */
  hand: Card[] | null;
  /** The cards this seat has committed to pass; `null` for a spectator. */
  myPassing: Card[] | null;
  /** What this seat gave and got in the last exchange; `null` for a spectator or before it. */
  myExchange: { gave: Card[]; got: Card[] } | null;
};

/**
 * One move: a seat's whole pass (`k: 'pass'`, its three cards in deck order)
 * or one card played (`k: 'play'`). The kind is on the move so a move can be
 * told, or hidden, without the position; a pass says whose it is by its cards,
 * which only one seat holds.
 */
export type HeartsMove = { k: 'pass'; cards: Card[] } | { k: 'play'; c: Card };
