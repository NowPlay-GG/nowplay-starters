/**
 * The Hearts table as the seat looking at it sees it: every decision the
 * board makes, as a pure function of the view the host sends. `Board.svelte`
 * only draws what this returns.
 *
 * Who sits where: the seat looking is at the bottom, and clockwise from it,
 * the seat it passes left to on its left, then across at the top, then the
 * right. A spectator sits where P1 sits and is shown no hand.
 *
 * Which cards may be played is the rules' own `playableCards`, over the
 * public fields of the view; the board decides nothing the engine does.
 */
// The kit's plain-TypeScript entry, so this file runs in a test without Svelte's compiler.
import type { TrickPlay, TrickSide } from '@nowplay/cards';
import { cardName, type HandCard, type Rank, type Suit } from '@nowplay/cards/cards';
import type { FrameView, SeatId } from '@nowplay/sdk';
import { HEARTS_SEATS, heartsCartridge } from '../../engine/src/cartridge';
import { passOffset, playableCards, pointsOf } from '../../engine/src/engine/rules';
import type { Card, HeartsMove, HeartsState, HeartsView, Player } from '../../engine/src/engine/types';

/** How long another seat's card is held on screen before the next view, and a finished trick. */
export const CARD_MS = 450;
export const TRICK_MS = 1100;

const SIDES: readonly TrickSide[] = ['bottom', 'left', 'top', 'right'];
const SUIT: Record<string, Suit> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' };
/** By `passOffset`: how many seats round the table the pass goes. */
const DIRECTION = ['hold', 'left', 'across', 'right'] as const;
export type Direction = (typeof DIRECTION)[number];

/** A card as the kit draws it; its id is the engine's two characters. */
export const face = (c: Card): HandCard => ({ id: c, rank: (c[0] === 'T' ? '10' : c[0]) as Rank, suit: SUIT[c[1]] });
const words = (c: Card): string => cardName(face(c));

/** A place in words. */
const PLACE: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth' };

/** "Ada", "Ada and Bo", "Ada, Bo and Cy". */
const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export interface SeatModel {
  seat: SeatId;
  player: Player;
  side: TrickSide;
  name: string;
  /** Cards in the hand, a committed pass included: what the seat holds face down. */
  cards: number;
  /** Penalty points so far, this hand's included. */
  total: number;
  /** Of `total`, the points taken this hand. */
  thisHand: number;
  toMove: boolean;
  /** Has committed its pass this hand. */
  committed: boolean;
}

export interface TableModel {
  /** The seat looking, or null for a spectator. */
  me: Player | null;
  /** Bottom, left, top, right. */
  seats: SeatModel[];
  phase: HeartsView['phase'];
  handNo: number;
  /** Where play stands (hand, phase, trick, cards on it): a turn at a new place is a new turn. */
  at: string;
  direction: Direction;
  /** This seat's hand, or null for a spectator. */
  hand: HandCard[] | null;
  /** The cards this seat has committed to pass. */
  passing: HandCard[];
  /** The ids this seat received in the last pass. */
  got: string[];
  canPass: boolean;
  canPlay: boolean;
  /** The ids that may be played now, or null when this seat may not play. */
  playable: string[] | null;
  /** The trick on the table, or the one just taken until the next card. */
  trick: TrickPlay[];
  takenBy: string | null;
  /** What to do, or what is happening. */
  prompt: string;
  /** A line about this hand's pass: what came in, or that there was none. */
  note: string | null;
  /** What the last hand scored, while the next has not begun. */
  handOver: string | null;
  over: boolean;
}

export function table(frame: FrameView): TableModel | null {
  const view = frame.view as HeartsView | null;
  if (view === null) return null;
  const me = frame.seat === null ? null : (HEARTS_SEATS.indexOf(frame.seat as (typeof HEARTS_SEATS)[number]) as Player);
  const bottom = me ?? 0;
  /**
   * The game is over on the board: the last hand is scored into `scores`.
   *
   * Read from the position: the thirteenth trick of the last hand is the only
   * time `trickNo` reaches 13, since any other hand's deals the next. Not from
   * `result` alone: an older live host sent the platform's whole store as the
   * view, where the platform writes its own result object at every end, a
   * hand played out as much as one a clock stopped. A current host sends
   * Hearts' view alone. Hearts' own result, a seat or `'draw'`, still counts.
   */
  // The `typeof` test exists only for an older host still in service; it goes once every host sends a board its view alone.
  const played = view.trickNo >= 13 || (view.result !== null && typeof view.result !== 'object');
  /** Over on the board, or ended by the platform before it was (everyone else stopped playing). */
  const over = played || !!frame.result;
  const at = (p: number): Player => ((bottom + p) % 4) as Player;
  const nameOf = (p: Player): string => frame.players.seats[HEARTS_SEATS[p]] ?? HEARTS_SEATS[p];
  /** A seat in a sentence: "You" for the seat looking, whose name on the platform is its own. */
  const who = (p: Player): string => (p === me ? 'You' : nameOf(p));

  const seats = SIDES.map((side, i): SeatModel => {
    const p = at(i);
    const thisHand = played ? 0 : view.taken[p];
    return {
      seat: HEARTS_SEATS[p],
      player: p,
      side,
      name: nameOf(p),
      cards: view.handCounts[p] + view.passCounts[p],
      total: view.scores[p] + thisHand,
      thisHand,
      toMove: !over && view.phase === 'play' && view.toMove === p,
      committed: view.phase === 'pass' && view.passCounts[p] > 0,
    };
  });
  const sideOf = (p: Player): TrickSide => SIDES[(p - bottom + 4) % 4];

  const offset = passOffset(view.handNo);
  const direction = DIRECTION[offset];
  const may = frame.interactive && !frame.movePending && !over && me !== null;
  const passing = (view.myPassing ?? []).map(face);
  const canPass = may && view.phase === 'pass' && passing.length === 0;
  const canPlay = may && view.phase === 'play' && view.toMove === me;
  const playable = canPlay ? playableCards(view as unknown as HeartsState, view.hand ?? []) : null;

  const shown = view.trick.length > 0 ? view.trick : (view.lastTrick?.plays ?? []);
  const trick = shown.map((pl) => ({ side: sideOf(pl.p), who: who(pl.p), face: face(pl.c) }));
  const takenBy = view.trick.length === 0 && view.lastTrick ? who(view.lastTrick.winner) : null;

  const prompt = ((): string => {
    if (over) {
      const places = frame.result?.places;
      // A host that will send its result has not finished the game yet: claim nothing until it does.
      if (!places && frame.status !== 'finished') return 'Game over.';
      // A player who left a table that plays on is sent their own place, the only one decided.
      if (places && !HEARTS_SEATS.every((s) => s in places)) {
        const place = me === null ? undefined : places[HEARTS_SEATS[me]];
        return place ? `Your game is over: you finish ${PLACE[place] ?? place}. A bot plays your seat.` : 'Your game is over.';
      }
      // The platform's places when it has sent them: a seat that left is placed
      // last whatever the bot scored for it, and the platform's card says so.
      // Without them (a natural end on a screen that sends none), the lowest score.
      const winners = places ? seats.filter((s) => places[s.seat] === 1) : seats.filter((s) => s.total === Math.min(...view.scores));
      // A score only once the board has scored the game, and only one all the winners share.
      const on = played && new Set(winners.map((s) => s.total)).size === 1 ? ` on ${heartsCartridge.formatScore!(-winners[0].total)}` : '';
      const mine = winners.some((s) => s.player === me);
      const names = [...(mine ? ['you'] : []), ...winners.filter((s) => s.player !== me).map((s) => s.name)];
      // A shared first is a draw, as the platform books it, for those who share it.
      const verdict =
        winners.length === 0 ? 'Game over: it counts for nobody'
        : winners.length > 1 ? `${mine ? 'Draw' : 'Game over'}: ${list(names)} tied for first${on}`
        : mine ? `Game over: you win${on}` : `Game over: ${names[0]} wins${on}`;
      const gone = (frame.result?.left ?? []).map((s) => (s === frame.seat ? 'you' : (frame.players.seats[s] ?? s)));
      return `${verdict}.${gone.length > 0 ? ` A bot played on for ${list(gone)}.` : ''}`;
    }
    if (view.phase === 'pass') {
      if (me === null) return `Everyone chooses three cards to pass ${direction}.`;
      const to = nameOf(((me + offset) % 4) as Player);
      if (passing.length === 0) return frame.movePending ? 'Your pass is on its way.' : `Choose three cards to pass ${direction}, to ${to}.`;
      const waiting = seats.filter((s) => !s.committed).map((s) => s.name);
      return `Passed to ${to}. Waiting for ${list(waiting)}.`;
    }
    // This seat's turn, but no move to make here: one already sent, or a view the host does not let it move on.
    if (!canPlay && view.toMove === me) return frame.movePending ? 'Your move is on its way.' : 'Your turn.';
    if (!canPlay) return `${nameOf(view.toMove)} to play.`;
    if (view.trick.length > 0) return `Follow ${SUIT[view.trick[0].c[1]]} if you can.`;
    if (view.trickNo === 0) return 'Lead the two of clubs.';
    return view.heartsBroken ? 'Your lead.' : 'Your lead. Hearts are not broken yet.';
  })();

  const note = ((): string | null => {
    if (view.phase !== 'play' || view.trickNo > 0 || over) return null;
    if (offset === 0) return 'No pass this hand.';
    if (!view.myExchange || me === null) return null;
    const from = nameOf(((me - offset + 4) % 4) as Player);
    return `From ${from}: ${view.myExchange.got.map(words).join(', ')}.`;
  })();

  const handOver = ((): string | null => {
    if (!view.lastHand || (!played && (view.trickNo > 0 || view.trick.length > 0))) return null;
    const { points, moon } = view.lastHand;
    if (moon !== null) return `${who(moon)} shot the moon: 26 points to everyone else.`;
    // A one-hand game (`single_hand`) has no last hand, only the hand.
    return `${view.variant === 'single_hand' ? 'The hand' : 'Last hand'}: ${seats.map((s) => `${who(s.player)} ${points[s.player]}`).join(', ')}.`;
  })();

  return {
    me,
    seats,
    phase: view.phase,
    handNo: view.handNo,
    at: `${view.handNo}:${view.phase}:${view.trickNo}:${view.trick.length}`,
    direction,
    hand: me === null ? null : (view.hand ?? []).map(face),
    passing,
    got: view.myExchange?.got ?? [],
    canPass,
    canPlay,
    playable,
    trick,
    takenBy,
    prompt,
    note,
    handOver,
    over,
  };
}

/**
 * One move a view, however fast the presses: `view()` on every fresh view
 * opens the gate, `send()` says whether a move may go out and closes it. Keyed
 * on the view, not its `seq`, which a new game under `nowplay dev` restarts at 0.
 */
export function moveGate(): { view(): void; send(): boolean } {
  let open = false;
  return {
    view() {
      open = true;
    },
    send() {
      const was = open;
      open = false;
      return was;
    },
  };
}

/**
 * How long to keep showing `frame` before saying it has been shown, in ms.
 * Another seat's card is held a beat, and a finished trick longer, so the
 * table can be read; the host holds its move log and clock meanwhile. A view
 * already drawn (`seq` is `drawn`), a cut, a pass, and a view in which this
 * seat may move are let go at once.
 */
export function holdFor(frame: FrameView, drawn: number): number {
  const view = frame.view as HeartsView | null;
  const last = frame.lastAction as HeartsMove | null;
  if (frame.seq === drawn || view === null || last?.k !== 'play' || frame.interactive) return 0;
  return view.trick.length === 0 && view.lastTrick !== null ? TRICK_MS : CARD_MS;
}

/**
 * What the page should hear when `frame` is first drawn, `prev` being the
 * table as last drawn: a trick taken (and the hand it ended), the cards a pass
 * brought in, a hand with no pass, and the prompt when it changes what this
 * seat should do: its turn arriving, its pass committed, the game over (and
 * its line again, when the platform's result arrives and changes it). A
 * re-render of the same turn says nothing again. Every card played is the
 * host's to describe, in its move log.
 */
export function said(t: TableModel, frame: FrameView, prev: TableModel | null = null): string | null {
  const view = frame.view as HeartsView | null;
  if (view === null) return null;
  const last = frame.lastAction as HeartsMove | null;
  const out: string[] = [];
  // Play has moved since the table was last drawn. A screen sends the same
  // position again under a new `seq` whenever its props change (`movePending`
  // flipping on a move sent), and that is no news.
  const moved = prev === null || prev.at !== t.at || freshDeal(prev, t);
  if (moved && last?.k === 'play' && t.takenBy !== null) {
    const points = view.lastTrick!.plays.reduce((n, pl) => n + pointsOf(pl.c), 0);
    out.push(`${t.takenBy} took the trick${points ? `, ${points} ${points === 1 ? 'point' : 'points'}` : ''}.`);
    if (t.handOver) out.push(t.handOver);
  } else if (moved && last?.k !== 'play' && view.phase === 'play' && view.trick.length === 0 && t.note?.startsWith('From ')) {
    out.push(t.note);
  }
  if (t.note === 'No pass this hand.' && prev?.note !== t.note) out.push(t.note);
  const turn = (x: TableModel | null) => !!x && (x.canPass || x.canPlay);
  // A new turn is told by where play stands, not by the seat having been able
  // to move on the view before: a seat that takes a trick with the fourth card
  // could move on both views, and still has a new turn, its lead.
  const newTurn = turn(t) && (!turn(prev) || prev!.at !== t.at || freshDeal(prev, t));
  const committed = t.passing.length > 0 && (prev?.passing.length ?? 0) === 0;
  // The game over, and its line again when the platform's result changes it.
  const ended = t.over && (!prev?.over || prev.prompt !== t.prompt);
  if (newTurn || committed || ended) out.push(t.prompt);
  return out.length > 0 ? out.join(' ') : null;
}

/**
 * Whether `t` is the first view of a new deal for this seat, after `prev`:
 * thirteen cards, nothing passed or played from them yet, and not the hand
 * `prev` held (a new hand of the game, or a new game). The kit keeps a hand's
 * arrangement and selection across views, so a new deal is laid out afresh.
 */
export function freshDeal(prev: TableModel | null, t: TableModel): boolean {
  if (t.hand === null || t.hand.length !== 13 || t.passing.length > 0 || t.got.length > 0) return false;
  // No trick begun: `trick` itself still shows the last hand's final trick.
  if (!/:0:0$/.test(t.at)) return false;
  const ids = t.hand.map((c) => c.id).join();
  return prev === null || prev.handNo !== t.handNo || (prev.hand ?? []).map((c) => c.id).join() !== ids;
}

/**
 * The hand in suit order once a pass brings cards in, which the kit adds at
 * the end of the player's arrangement; or null to leave it. Only a hand the
 * player had left in suit order is sorted: an arrangement of their own stays.
 */
export function arrangeAfterPass(order: string[], hand: string[], got: string[]): string[] | null {
  const kept = order.filter((id) => !got.includes(id));
  const expected = hand.filter((id) => !got.includes(id));
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
  return same(kept, expected) && !same(order, hand) ? hand : null;
}
