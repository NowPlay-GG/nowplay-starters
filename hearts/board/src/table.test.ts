import { describe, expect, it } from 'vitest';
import type { FrameView } from '@nowplay/sdk';
import { cardWords, heartsCartridge } from '../../engine/src/cartridge';
import { applyMove, create, legalMoves, passOptions } from '../../engine/src/engine/rules';
import type { HeartsState } from '../../engine/src/engine/types';
import { arrangeAfterPass, freshDeal, holdFor, moveGate, said, table, CARD_MS, TRICK_MS } from './table';

const NAMES = { P1: 'Ada', P2: 'Bo', P3: 'Cy', P4: 'Di' } as const;

/** What a host hands the board for `seat`, on a real position. */
function frameOf(state: HeartsState, seat: 'P1' | 'P2' | 'P3' | 'P4' | null, over: Partial<FrameView> = {}): FrameView {
  return {
    seq: 1,
    view: heartsCartridge.getStateForSeat!(state, seat),
    seat,
    interactive: false,
    status: state.result === null ? 'playing' : 'finished',
    lastAction: null,
    movePending: false,
    players: { you: 'You', opponent: 'Them', seats: { ...NAMES } },
    ...over,
  };
}

/** The game after every seat has passed its first three cards. */
function passed(state: HeartsState): HeartsState {
  let s = state;
  for (const hand of s.hands.map((h) => h.slice(0, 3))) s = applyMove(s, { k: 'pass', cards: hand });
  return s;
}

const deal = create('x0123456789abcdef0123456789abcdef');

describe('the seats around the table', () => {
  it('puts the seat looking at the bottom, the seat it passes left to on its left, and names each from players.seats', () => {
    const t = table(frameOf(deal, 'P3'))!;
    expect(t.seats.map((s) => [s.side, s.seat, s.name])).toEqual([
      ['bottom', 'P3', 'Cy'],
      ['left', 'P4', 'Di'],
      ['top', 'P1', 'Ada'],
      ['right', 'P2', 'Bo'],
    ]);
  });

  it('falls back to the seat id when the host names no seat', () => {
    const t = table(frameOf(deal, 'P1', { players: { you: 'You', opponent: 'Them', seats: {} } }))!;
    expect(t.seats.map((s) => s.name)).toEqual(['P1', 'P2', 'P3', 'P4']);
  });

  it('seats a spectator at P1, with no hand and nothing of any seat', () => {
    const t = table(frameOf(deal, null))!;
    expect(t.me).toBeNull();
    expect(t.seats[0].seat).toBe('P1');
    expect(t.hand).toBeNull();
    expect(t.passing).toEqual([]);
    expect(t.canPass || t.canPlay).toBe(false);
    expect(t.prompt).toBe('Everyone chooses three cards to pass left.');
  });

  it('draws nothing until there is a view', () => {
    expect(table(frameOf(deal, 'P1', { view: null }))).toBeNull();
  });
});

describe('the pass', () => {
  it('asks for three cards and names where they go', () => {
    const t = table(frameOf(deal, 'P1', { interactive: true }))!;
    expect(t.direction).toBe('left');
    expect(t.canPass).toBe(true);
    expect(t.prompt).toBe('Choose three cards to pass left, to Bo.');
    expect(t.hand).toHaveLength(13);
  });

  it('waits for the others by name once this seat has committed', () => {
    const after = applyMove(deal, passOptions(deal.hands[1])[0]);
    const t = table(frameOf(after, 'P2', { interactive: false }))!;
    expect(t.canPass).toBe(false);
    expect(t.passing).toHaveLength(3);
    expect(t.hand).toHaveLength(10);
    // Clockwise from the seat looking, as they sit.
    expect(t.prompt).toBe('Passed to Cy. Waiting for Cy, Di and Ada.');
    expect(t.seats.find((s) => s.seat === 'P2')!.committed).toBe(true);
    expect(t.seats.find((s) => s.seat === 'P1')!.committed).toBe(false);
  });

  it('rotates left, right, across, then holds', () => {
    const directions = [0, 1, 2, 3, 4].map((handNo) => table(frameOf({ ...deal, handNo }, 'P1'))!.direction);
    expect(directions).toEqual(['left', 'right', 'across', 'hold', 'left']);
  });

  it('says a held hand is played as dealt', () => {
    const held = { ...deal, handNo: 3, phase: 'play' as const };
    expect(table(frameOf(held, 'P1'))!.note).toBe('No pass this hand.');
  });

  it('says what came in once the pass resolves', () => {
    const s = passed(deal);
    const t = table(frameOf(s, 'P1'))!;
    expect(t.note).toBe(`From Di: ${s.exchanged![0].got.map(cardWords).join(', ')}.`);
  });
});

describe('play', () => {
  const s = passed(deal);
  const leader = (['P1', 'P2', 'P3', 'P4'] as const)[s.toMove];

  it('offers only the cards the rules allow, to the seat to move', () => {
    const t = table(frameOf(s, leader, { interactive: true }))!;
    expect(t.canPlay).toBe(true);
    expect(t.playable).toEqual(['2C']);
    expect(t.prompt).toBe('Lead the two of clubs.');
  });

  it('offers nothing to a seat that is not to move', () => {
    const other = (['P1', 'P2', 'P3', 'P4'] as const)[(s.toMove + 1) % 4];
    const t = table(frameOf(s, other))!;
    expect(t.canPlay).toBe(false);
    expect(t.playable).toBeNull();
    expect(t.prompt).toBe(`${NAMES[leader]} to play.`);
  });

  it('shows the trick in play order on the side each seat sits, and keeps a taken trick until the next card', () => {
    let after = s;
    for (let i = 0; i < 4; i++) after = applyMove(after, legalMoves(after)[0]);
    const t = table(frameOf(after, 'P1'))!;
    expect(t.trick).toHaveLength(4);
    expect(t.trick[0].side).toBe(t.seats.find((x) => x.seat === leader)!.side);
    // Named as the table would say it: "You" for the seat looking, which on the platform is its own display name.
    const winner = after.lastTrick!.winner;
    expect(t.takenBy).toBe(winner === 0 ? 'You' : NAMES[(['P1', 'P2', 'P3', 'P4'] as const)[winner]]);
    const seen = (['P1', 'P2', 'P3', 'P4'] as const)[winner];
    expect(table(frameOf(after, seen))!.takenBy).toBe('You');
  });

  it('counts each seat in penalty points: the total, and this hand on top', () => {
    const mid = { ...s, scores: [10, 20, 30, 40], taken: [0, 3, 13, 0] };
    const t = table(frameOf(mid, 'P1'))!;
    expect(t.seats.map((x) => [x.total, x.thisHand])).toEqual([[10, 0], [23, 3], [43, 13], [40, 0]]);
  });
});

describe('hand and game over', () => {
  it('says what the last hand scored, and who shot the moon', () => {
    const next = { ...deal, handNo: 1, lastHand: { points: [26, 0, 26, 26], moon: 1 as const } };
    expect(table(frameOf(next, 'P1'))!.handOver).toBe('Bo shot the moon: 26 points to everyone else.');
    const plain = { ...deal, handNo: 1, lastHand: { points: [3, 13, 0, 10], moon: null } };
    expect(table(frameOf(plain, 'P1'))!.handOver).toBe('Last hand: You 3, Bo 13, Cy 0, Di 10.');
    expect(table(frameOf(plain, null))!.handOver).toBe('Last hand: Ada 3, Bo 13, Cy 0, Di 10.');
    const mine = { ...next, lastHand: { points: [0, 26, 26, 26], moon: 0 as const } };
    expect(table(frameOf(mine, 'P1'))!.handOver).toBe('You shot the moon: 26 points to everyone else.');
  });

  it('names the winner by the lowest score, and does not count the final hand twice', () => {
    const over = { ...deal, phase: 'play' as const, result: 2 as const, scores: [104, 60, 41, 77], taken: [12, 0, 1, 13] };
    const t = table(frameOf(over, 'P1'))!;
    expect(t.over).toBe(true);
    expect(t.prompt).toBe('Game over: Cy wins on 41 points.');
    expect(t.seats.map((x) => x.total)).toEqual([104, 60, 41, 77]);
    expect(t.canPlay || t.canPass).toBe(false);
    expect(table(frameOf(over, 'P3'))!.prompt).toBe('Game over: you win on 41 points.');
  });

  it('names every seat sharing the lowest score as tied for first', () => {
    const tie = { ...deal, phase: 'play' as const, result: 'draw' as const, scores: [100, 40, 40, 70] };
    expect(table(frameOf(tie, 'P1'))!.prompt).toBe('Game over: Bo and Cy tied for first on 40 points.');
    expect(table(frameOf(tie, null))!.prompt).toBe('Game over: Bo and Cy tied for first on 40 points.');
  });

  // The platform books a shared first as a draw, on the card and in the record.
  it('tells a seat in a tie for first that it is a draw, and with whom', () => {
    const tie = { ...deal, phase: 'play' as const, result: 'draw' as const, scores: [40, 40, 90, 70] };
    expect(table(frameOf(tie, 'P1'))!.prompt).toBe('Draw: you and Bo tied for first on 40 points.');
  });

  it('calls a one-hand game’s hand "the hand", not the last one', () => {
    const one = { ...deal, variant: 'single_hand' as const, result: 1 as const, lastHand: { points: [3, 0, 13, 10], moon: null } };
    expect(table(frameOf(one, 'P1'))!.handOver).toBe('The hand: You 3, Bo 0, Cy 13, Di 10.');
  });
});

describe('game over, when the platform sends its result', () => {
  // A one-hand game played out. Bo stalled and a bot played the seat on, so the
  // platform placed Bo last, whatever the bot scored: on the board Bo and Di
  // tie for the lowest score, and only Di won.
  const hand = { ...deal, variant: 'single_hand' as const, phase: 'play' as const, result: 'draw' as const, scores: [5, 0, 21, 0] };
  const boLeft = { places: { P1: 2, P2: 4, P3: 3, P4: 1 }, left: ['P2' as const], endReason: 'completed' };

  it('without it, still says what its own scores say', () => {
    expect(table(frameOf(hand, 'P1'))!.prompt).toBe('Game over: Bo and Di tied for first on 0 points.');
  });

  it('names the winner the platform placed first, and the seat that left as gone, to a seat that stayed', () => {
    expect(table(frameOf(hand, 'P1', { result: boLeft }))!.prompt).toBe('Game over: Di wins on 0 points. A bot played on for Bo.');
    expect(table(frameOf(hand, 'P4', { result: boLeft }))!.prompt).toBe('Game over: you win on 0 points. A bot played on for Bo.');
  });

  it('tells the seat that left that it did not tie for first, and that a bot played on for it', () => {
    expect(table(frameOf(hand, 'P2', { result: boLeft }))!.prompt).toBe('Game over: Di wins on 0 points. A bot played on for you.');
  });

  it('tells a spectator the same, by name', () => {
    const t = table(frameOf(hand, null, { result: boLeft }))!;
    expect(t.prompt).toBe('Game over: Di wins on 0 points. A bot played on for Bo.');
    expect(t.hand).toBeNull();
  });

  it('names everyone the platform placed first, a shared first included', () => {
    const shared = { places: { P1: 3, P2: 1, P3: 4, P4: 1 }, left: ['P3' as const], endReason: 'completed' };
    expect(table(frameOf(hand, 'P1', { result: shared }))!.prompt).toBe('Game over: Bo and Di tied for first on 0 points. A bot played on for Cy.');
    expect(table(frameOf(hand, 'P2', { result: shared }))!.prompt).toBe('Draw: you and Di tied for first on 0 points. A bot played on for Cy.');
  });

  it('reads a natural end with a tie exactly as it reads without the result', () => {
    const tie = { ...deal, phase: 'play' as const, result: 'draw' as const, scores: [40, 40, 90, 70] };
    const played = { places: { P1: 1, P2: 1, P3: 4, P4: 3 }, left: [], endReason: 'completed' };
    for (const seat of ['P1', 'P2', 'P3', null] as const) {
      expect(table(frameOf(tie, seat, { result: played }))!.prompt).toBe(table(frameOf(tie, seat))!.prompt);
    }
    expect(table(frameOf(tie, 'P1', { result: played }))!.prompt).toBe('Draw: you and Bo tied for first on 40 points.');
    expect(table(frameOf(tie, 'P3', { result: played }))!.prompt).toBe('Game over: Ada and Bo tied for first on 40 points.');
  });

  it('names no winner when the game counted for nobody', () => {
    const stalled = { places: { P1: 0, P2: 0, P3: 0, P4: 0 }, left: ['P2' as const], endReason: 'stalled' };
    expect(table(frameOf(hand, 'P1', { result: stalled }))!.prompt).toBe('Game over: it counts for nobody. A bot played on for Bo.');
    // No seat first, though not every seat is at 0: the last two stalled, and two had left before them.
    const lapsed = { places: { P1: 4, P2: 3, P3: 0, P4: 0 }, left: ['P1' as const, 'P2' as const], endReason: 'timeout' };
    expect(table(frameOf(hand, 'P3', { result: lapsed }))!.prompt).toBe('Game over: it counts for nobody. A bot played on for Ada and Bo.');
  });

  it('tells a player who left a table that plays on their own place, the only one decided, and names no winner', () => {
    // What the platform sends the leaver: their place alone, while the others play on.
    const mine = { places: { P2: 4 }, left: ['P2' as const], endReason: 'timeout' };
    const t = table(frameOf(passed(deal), 'P2', { status: 'finished', result: mine }))!;
    expect(t.prompt).toBe('Your game is over: you finish fourth. A bot plays your seat.');
    expect(t.canPlay || t.canPass).toBe(false);
  });

  it('names no winner while the board is over and the host has not finished the game, which a result follows', () => {
    const t = table(frameOf(hand, 'P1', { status: 'playing' }))!;
    expect(t.over).toBe(true);
    expect(t.prompt).toBe('Game over.');
    const after = frameOf(hand, 'P1', { seq: 9, result: boLeft });
    expect(said(table(after)!, after, t)).toBe('Game over: Di wins on 0 points. A bot played on for Bo.');
  });

  it('counts a hand played to its end once, framed as an older live host framed it: the platform\'s result in the view\'s own `result`', () => {
    // A one-hand game played out by real moves. An older live host sent its
    // whole store, where the platform writes its own object into `result`
    // for every game, a natural end included.
    let s = create('x0123456789abcdef0123456789abcdef', 'single_hand');
    for (let i = 0; i < 80 && s.result === null; i++) s = applyMove(s, legalMoves(s)[0]);
    expect(s.result).not.toBeNull();
    const own = table(frameOf(s, 'P1'))!;
    const places = Object.fromEntries((['P1', 'P2', 'P3', 'P4'] as const).map((x, i) => [x, 1 + s.scores.filter((o) => o < s.scores[i]).length]));
    const live = frameOf(s, 'P1', { result: { places, left: [], endReason: 'completed' } });
    live.view = { ...(live.view as object), result: { matchId: 'm', winnerId: null, finishPositions: places, endReason: 'completed' } };
    const t = table(live)!;
    expect(t.seats.map((x) => x.total), 'the final hand counted once').toEqual(own.seats.map((x) => x.total));
    expect(t.seats.map((x) => x.thisHand)).toEqual([0, 0, 0, 0]);
    expect(t.handOver, 'the hand\'s summary stays').toBe(own.handOver);
    expect(t.handOver).not.toBeNull();
    expect(t.prompt).toBe(own.prompt);
    expect(t.prompt).toMatch(/ on \d+ points?\.$/);
  });

  it('claims no score for a hand nobody scored, framed as live frames it: the platform\'s result in the view\'s own `result`', () => {
    // On live the frame's view is the whole store, and GAME_OVER's payload has
    // replaced Hearts' own `result` in it (a timeout mid-hand, here).
    const result = { places: { P1: 1, P2: 1, P3: 4, P4: 3 }, left: ['P3' as const, 'P4' as const], endReason: 'timeout' };
    const led = passed(deal);
    const mid = { ...applyMove(led, legalMoves(led)[0]), lastHand: { points: [3, 13, 0, 10], moon: null } };
    const live = frameOf(mid, 'P1', { status: 'finished', result });
    live.view = { ...(live.view as object), result: { matchId: 'm', winnerId: null, finishPositions: result.places, endReason: 'timeout' } };
    const t = table(live)!;
    expect(t.prompt).toBe('Draw: you and Bo tied for first. A bot played on for Cy and Di.');
    expect(t.handOver, 'not the last hand\'s summary').toBeNull();
    expect(t.seats.map((s) => s.thisHand), 'this hand\'s points are not zeroed').toEqual(table(frameOf(mid, 'P1'))!.seats.map((s) => s.thisHand));
  });

  it('is over when the result comes before the hand ends, and claims no score', () => {
    const t = table(frameOf(passed(deal), 'P1', { result: { places: { P1: 1, P2: 1, P3: 4, P4: 3 }, left: ['P3', 'P4'], endReason: 'timeout' } }))!;
    expect(t.over).toBe(true);
    expect(t.canPlay || t.canPass).toBe(false);
    expect(t.prompt).toBe('Draw: you and Bo tied for first. A bot played on for Cy and Di.');
  });

  it('says the corrected line when the result arrives after the board has called the game over', () => {
    const before = frameOf(hand, 'P1', { seq: 7 });
    const after = frameOf(hand, 'P1', { seq: 8, result: boLeft });
    expect(said(table(after)!, after, table(before))).toBe('Game over: Di wins on 0 points. A bot played on for Bo.');
    expect(said(table(after)!, after, table(after))).toBeNull();
  });
});

describe('the prompt on this seat’s turn', () => {
  // P1 to move, mid-hand, holding a diamond and a spade.
  const mid = (over: Partial<HeartsState>): HeartsState => ({
    ...deal, phase: 'play', trickNo: 3, toMove: 0, hands: [['2D', '3S'], ['4D'], ['5D'], ['6D']], ...over,
  });

  it('names the suit that was led, not the last one played', () => {
    const s = mid({ trick: [{ p: 2, c: '5D' }, { p: 3, c: '9S' }] });
    expect(table(frameOf(s, 'P1', { interactive: true }))!.prompt).toBe('Follow diamonds if you can.');
  });

  it('says on a lead whether hearts are broken', () => {
    expect(table(frameOf(mid({ heartsBroken: false }), 'P1', { interactive: true }))!.prompt).toBe('Your lead. Hearts are not broken yet.');
    expect(table(frameOf(mid({ heartsBroken: true }), 'P1', { interactive: true }))!.prompt).toBe('Your lead.');
  });

  it('says a move is on its way, not this seat’s own name, while it is pending', () => {
    expect(table(frameOf(mid({}), 'P1', { interactive: true, movePending: true }))!.prompt).toBe('Your move is on its way.');
    expect(table(frameOf(deal, 'P1', { interactive: true, movePending: true }))!.prompt).toBe('Your pass is on its way.');
    expect(table(frameOf(mid({}), 'P1', { interactive: false }))!.prompt).toBe('Your turn.');
  });
});

describe('the hand after a pass', () => {
  const hand = ['2C', '5C', '9D', 'QS', 'AH'];
  const got = ['5C', 'QS'];

  it('sorts the cards that came in into a hand the player left in order', () => {
    expect(arrangeAfterPass(['2C', '9D', 'AH', '5C', 'QS'], hand, got)).toEqual(hand);
  });

  it('leaves a hand the player arranged, and one already in order', () => {
    expect(arrangeAfterPass(['AH', '2C', '9D', '5C', 'QS'], hand, got)).toBeNull();
    expect(arrangeAfterPass(hand, hand, got)).toBeNull();
  });
});

describe('what the page hears', () => {
  const s = passed(deal);

  it('hears the cards a pass brought in on the view that resolves it, and not again', () => {
    const t = table(frameOf(s, 'P1'))!;
    expect(said(t, frameOf(s, 'P1'))).toBe(t.note);
    const first = applyMove(s, legalMoves(s)[0]);
    expect(said(table(frameOf(first, 'P1'))!, frameOf(first, 'P1', { lastAction: { k: 'play', c: '2C' } }))).toBeNull();
  });

  it('hears who took a trick, and what the hand scored when it was the last', () => {
    let after = s;
    for (let i = 0; i < 4; i++) after = applyMove(after, legalMoves(after)[0]);
    const f = frameOf(after, 'P1', { lastAction: { k: 'play', c: 'x' } });
    expect(said(table(f)!, f)).toMatch(/^(You|Bo|Cy|Di) took the trick\.$/);
    while (after.handNo === 0) after = applyMove(after, legalMoves(after)[0]);
    const g = frameOf(after, 'P1', { lastAction: { k: 'play', c: 'x' } });
    expect(said(table(g)!, g)).toMatch(/took the trick.* (Last hand: You \d+, Bo \d+, Cy \d+, Di \d+\.|shot the moon)/);
  });

  it('hears "your lead" when this seat takes a trick with its last card, though it could move on the view before too', () => {
    // Play until a trick's fourth card is the winner's own, and that seat leads next.
    let st = s;
    for (;;) {
      const next = applyMove(st, legalMoves(st)[0]);
      if (st.trick.length === 3 && next.toMove === st.toMove && next.result === null && next.handNo === st.handNo) break;
      st = next;
    }
    const seat = (['P1', 'P2', 'P3', 'P4'] as const)[st.toMove];
    const after = applyMove(st, legalMoves(st)[0]);
    const before = table(frameOf(st, seat, { interactive: true }))!;
    const f = frameOf(after, seat, { interactive: true, lastAction: legalMoves(st)[0] });
    expect(said(table(f)!, f, before)).toMatch(/^You took the trick(, \d+ points?)?\. Your lead\./);
    // Drawn again at the same position, none of it is news.
    expect(said(table(f)!, f, table(f))).toBeNull();
  });

  it('does not hear a trick taken again when the same position is sent again (a new seq, movePending flipping)', () => {
    let after = s;
    for (let i = 0; i < 4; i++) after = applyMove(after, legalMoves(after)[0]);
    const f = frameOf(after, 'P1', { seq: 7, lastAction: { k: 'play', c: 'x' } });
    const again = frameOf(after, 'P1', { seq: 8, lastAction: { k: 'play', c: 'x' }, movePending: true });
    expect(said(table(f)!, f, table(frameOf(s, 'P1')))).toMatch(/took the trick/);
    expect(said(table(again)!, again, table(f))).toBeNull();
  });

  it('does not hear what a pass brought in again when the same position is sent again', () => {
    const f = frameOf(s, 'P1', { seq: 7 });
    const again = frameOf(s, 'P1', { seq: 8, movePending: true });
    expect(said(table(f)!, f, table(frameOf(deal, 'P1')))).toMatch(/^From Di: /);
    expect(said(table(again)!, again, table(f))).toBeNull();
  });

  it('hears the prompt when this seat comes to move, and not again on the same turn', () => {
    const waiting = table(frameOf(deal, 'P1'))!;
    const f = frameOf(deal, 'P1', { interactive: true });
    expect(said(table(f)!, f, waiting)).toBe('Choose three cards to pass left, to Bo.');
    expect(said(table(f)!, f, table(f))).toBeNull();
  });

  it('hears its own pass committed, a hand with no pass, and the end of the game', () => {
    const before = table(frameOf(deal, 'P2', { interactive: true }))!;
    const after = applyMove(deal, passOptions(deal.hands[1])[0]);
    const f = frameOf(after, 'P2');
    expect(said(table(f)!, f, before)).toBe('Passed to Cy. Waiting for Cy, Di and Ada.');

    const held = { ...deal, handNo: 3, phase: 'play' as const };
    const g = frameOf(held, 'P1');
    expect(said(table(g)!, g, table(frameOf({ ...deal, handNo: 3 }, 'P1')))).toBe('No pass this hand.');
    expect(said(table(g)!, g, table(g))).toBeNull();

    const over = { ...deal, phase: 'play' as const, result: 2 as const, scores: [104, 60, 41, 77] };
    const h = frameOf(over, 'P1');
    expect(said(table(h)!, h, table(frameOf(deal, 'P1')))).toBe('Game over: Cy wins on 41 points.');
    expect(said(table(h)!, h, table(h))).toBeNull();
  });
});

describe('a new deal', () => {
  const s = passed(deal);
  const other = create('xfedcba9876543210fedcba9876543210');

  it('is a fresh hand: a new game, and the next hand of a game to 100', () => {
    expect(freshDeal(table(frameOf(s, 'P1')), table(frameOf(other, 'P1'))!)).toBe(true);
    // A new game at the same place in the deal is still a new turn to hear about.
    const again = frameOf(other, 'P1', { interactive: true });
    expect(said(table(again)!, again, table(frameOf(deal, 'P1', { interactive: true })))).toMatch(/^Choose three cards/);
    let st = s;
    while (st.handNo === 0) st = applyMove(st, legalMoves(st)[0]);
    let last = s;
    while (applyMove(last, legalMoves(last)[0]).handNo === 0) last = applyMove(last, legalMoves(last)[0]);
    expect(freshDeal(table(frameOf(last, 'P1')), table(frameOf(st, 'P1'))!)).toBe(true);
    expect(freshDeal(null, table(frameOf(deal, 'P1'))!)).toBe(true);

    // The fourth hand passes nothing: its first view is in play, still showing the last hand's final trick.
    let held = s;
    while (held.handNo < 3) held = applyMove(held, legalMoves(held)[0]);
    expect(held.lastTrick).not.toBeNull();
    expect(freshDeal(table(frameOf(last, 'P1')), table(frameOf(held, 'P1'))!)).toBe(true);
  });

  it('is not the same deal drawn again, a pass resolving, or a hand in play', () => {
    expect(freshDeal(table(frameOf(deal, 'P1')), table(frameOf(deal, 'P1', { interactive: true }))!)).toBe(false);
    expect(freshDeal(table(frameOf(deal, 'P1')), table(frameOf(s, 'P1'))!)).toBe(false);
    const played = applyMove(s, legalMoves(s)[0]);
    expect(freshDeal(table(frameOf(s, 'P1')), table(frameOf(played, 'P1'))!)).toBe(false);
    expect(freshDeal(null, table(frameOf(deal, null))!)).toBe(false);
  });
});

describe('one move a view', () => {
  it('lets one move out per view, however fast the presses, and one again on every fresh view', () => {
    const gate = moveGate();
    gate.view();
    expect([gate.send(), gate.send()]).toEqual([true, false]);
    // A new game under `nowplay dev` numbers its views from 0 again: the gate opens on the view, not the seq.
    gate.view();
    expect(gate.send()).toBe(true);
  });

  it('lets nothing out before a view has arrived', () => {
    expect(moveGate().send()).toBe(false);
  });
});

describe('how long a view is held', () => {
  const s = passed(deal);
  const one = applyMove(s, legalMoves(s)[0]);
  let four = s;
  for (let i = 0; i < 4; i++) four = applyMove(four, legalMoves(four)[0]);

  it('holds another seat’s card a beat, and a finished trick longer', () => {
    expect(holdFor(frameOf(one, 'P1', { seq: 5, lastAction: { k: 'play', c: '2C' } }), 4)).toBe(CARD_MS);
    expect(holdFor(frameOf(four, 'P1', { seq: 5, lastAction: { k: 'play', c: 'x' } }), 4)).toBe(TRICK_MS);
  });

  it('holds nothing for a view already drawn, a cut, a pass, or a seat that may move now', () => {
    expect(holdFor(frameOf(one, 'P1', { seq: 4, lastAction: { k: 'play', c: '2C' } }), 4)).toBe(0);
    expect(holdFor(frameOf(one, 'P1', { seq: 5, lastAction: null }), 4)).toBe(0);
    expect(holdFor(frameOf(one, 'P1', { seq: 5, lastAction: { k: 'pass', cards: [] } }), 4)).toBe(0);
    expect(holdFor(frameOf(one, 'P1', { seq: 5, interactive: true, lastAction: { k: 'play', c: '2C' } }), 4)).toBe(0);
  });
});
