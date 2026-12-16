/**
 * The table, mounted: what a player sees once the host hands the board a view.
 * The decisions are `table.ts`'s and tested there; this is the drawing.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FRAME_PROTOCOL, type FrameView } from '@nowplay/sdk';
import { heartsCartridge } from '../../engine/src/cartridge';
import { create } from '../../engine/src/engine/rules';
import type { HeartsState } from '../../engine/src/engine/types';
import Board from './Board.svelte';

let board: ReturnType<typeof mount> | undefined;

beforeEach(() => {
  // jsdom lays nothing out, so it has no ResizeObserver; the board asks for its height with one.
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  board = mount(Board, { target: document.body });
});

afterEach(() => {
  if (board) unmount(board);
  document.body.innerHTML = '';
});

/** Hands the board P1's view of a fresh deal, as the host does. */
function deal(state: HeartsState = create(7), interactive = true, seq = 1) {
  const view: FrameView = {
    seq,
    view: heartsCartridge.getStateForSeat!(state, 'P1'),
    seat: 'P1',
    interactive,
    status: 'playing',
    lastAction: null,
    movePending: false,
    players: { you: 'You', opponent: 'Them', seats: { P1: 'Ada', P2: 'Bo', P3: 'Cy', P4: 'Di' } },
  };
  window.dispatchEvent(new MessageEvent('message', { data: { protocol: FRAME_PROTOCOL, type: 'view', ...view }, source: window }));
  flushSync();
}

describe('the Hearts table', () => {
  it('waits for the deal until the host sends a view', () => {
    expect(document.body.textContent).toContain('Waiting for the deal');
  });

  it("draws the seat's thirteen cards and asks for three to pass", () => {
    deal();
    expect(document.body.textContent).not.toContain('Waiting for the deal');
    const hand = document.querySelector('.hand[role="group"]');
    expect(hand?.getAttribute('aria-label')).toMatch(/, 13 cards$/);
    expect(hand?.querySelectorAll('button')).toHaveLength(13);
    expect(document.querySelector('.actions button')?.textContent).toBe('Choose 3 more');
  });

  // A finished Learn Hearts hands the board a read-only view on P1's own turn.
  it('claims no turn on a read-only view of its own turn', () => {
    const base = create(7);
    deal({ ...base, phase: 'play', trickNo: 3, toMove: 0, hands: [['2D', '3S'], ['4D'], ['5D'], ['6D']] }, false);
    expect(document.querySelector('.hand[role="group"]')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/your turn|on its way/i);
    // Still on the page, and the prompt line too, so a replay's board keeps its height step to step.
    expect(document.querySelector('.actions button')?.textContent).toBe('Waiting');
    expect(document.querySelector('.prompt')).not.toBeNull();
  });

  // A live match that loses its connection, or whose clock runs out, re-posts the turn not interactive.
  it('keeps the button under focus when the turn turns read-only with nothing sent', () => {
    const state = { ...create(7), phase: 'play' as const, trickNo: 3, toMove: 0 as const, hands: [['2D', '3S'], ['4D'], ['5D'], ['6D']] };
    deal(state);
    const button = document.querySelector('.actions button') as HTMLButtonElement;
    button.focus();
    deal(state, false, 2);
    expect(document.activeElement).toBe(button);
    expect(button.textContent).toBe('Waiting');
  });

  it('stops saying "Sent" once the move is answered by a new position', () => {
    const state = { ...create(7), phase: 'play' as const, trickNo: 3, toMove: 0 as const, hands: [['2D', '3S'], ['4D'], ['5D'], ['6D']] };
    deal(state);
    (document.querySelector('.hand[role="group"] button') as HTMLButtonElement).click();
    flushSync();
    (document.querySelector('.actions button') as HTMLButtonElement).click();
    flushSync();
    deal({ ...state, toMove: 1 as const, trick: [{ p: 0 as const, c: '2D' }], hands: [['3S'], ['4D'], ['5D'], ['6D']] }, false, 2);
    expect(document.querySelector('.actions button')?.textContent).toBe('Waiting for your turn');
  });

  // Duel, Daily, Ladder, Tutorial and Showcase re-post the same position with `interactive: false`
  // and a new `seq` while a move is in flight: that is not an answer to it.
  it('keeps a sent move in flight through the host\'s non-interactive re-post, and the button under focus', () => {
    const state = { ...create(7), phase: 'play' as const, trickNo: 3, toMove: 0 as const, hands: [['2D', '3S'], ['4D'], ['5D'], ['6D']] };
    deal(state);
    (document.querySelector('.hand[role="group"] button') as HTMLButtonElement).click();
    flushSync();
    const button = document.querySelector('.actions button') as HTMLButtonElement;
    expect(button.textContent).toMatch(/^Play the /);
    button.focus();
    button.click();
    flushSync();
    deal(state, false, 2);
    expect(document.querySelector('.prompt')?.textContent).toBe('Your move is on its way.');
    expect(document.querySelector('.actions button')?.textContent).toBe('Sent');
    expect(document.activeElement).toBe(button);
    // Refused: the host hands the seat the move again on the same position.
    deal(state, true, 3);
    expect(document.querySelector('.actions button')?.textContent).toMatch(/^(Play the |Choose a card)/);
  });

  it('keeps a sent pass in flight through the re-post', () => {
    const state = create(7);
    deal(state);
    const cards = Array.from(document.querySelectorAll('.hand[role="group"] button')).slice(0, 3) as HTMLButtonElement[];
    for (const c of cards) c.click();
    flushSync();
    (document.querySelector('.actions button') as HTMLButtonElement).click();
    flushSync();
    deal(state, false, 2);
    expect(document.querySelector('.prompt')?.textContent).toBe('Your pass is on its way.');
    expect(document.querySelector('.actions button')?.textContent).toBe('Sent');
  });

  // jsdom lays nothing out, so this reads the rule. A name with a width cap of its own wraps inside the cap and the
  // points sit beside its first line ("GallantWalrus9 80 / 181"); uncapped, the chip wraps first, so a name that does
  // not fit takes the row and the points go under the whole of it.
  it('reads a seat as its whole name, then its points, with no number between the parts of a long name', () => {
    deal();
    const chip = document.querySelector('.seat.left .chip')!;
    expect(Array.from(chip.children).map((el) => el.className.split(' ')[0])).toEqual(['name', 'pts']);
    const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
    const name = rules.filter((r): r is CSSStyleRule => r instanceof CSSStyleRule && /^\.name\.svelte-/.test(r.selectorText));
    expect(name.length).toBeGreaterThan(0);
    for (const rule of name) expect(rule.style.getPropertyValue('max-width')).toBe('');
  });

  // Svelte trims the space at the start of an element's text, so " points" read as "13points".
  it('reads a seat\'s points to a screen reader with a space before each word', () => {
    deal({ ...create(7), scores: [10, 20, 30, 40], taken: [0, 3, 13, 0] });
    const texts = Array.from(document.querySelectorAll('.chip')).map((c) => [c.querySelector('.pts')?.textContent, c.querySelector('.plus')?.textContent]);
    expect(texts).toContainEqual(['23 points', '+3 this hand']);
    expect(texts).toContainEqual(['10 points', undefined]);
  });

  // jsdom lays nothing out, so this reads the board's own stylesheet, as mounted. The hand goes
  // under the table, as at every card table, except on a touch screen 700px wide or more (a phone
  // held sideways, where both stacked would not fit, or a tablet). The frame is as tall as the board says, so a
  // height query would be circular: a finger for a pointer is what tells that phone from a desktop.
  it('puts the hand beside the table only on a wide touch screen, so a desktop gets it underneath', () => {
    const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
    const beside = rules.filter(
      (rule): rule is CSSMediaRule =>
        rule instanceof CSSMediaRule &&
        Array.from(rule.cssRules).some((r) => r instanceof CSSStyleRule && /^\.board\.svelte-/.test(r.selectorText) && r.style.getPropertyValue('grid-template-columns') !== ''),
    );
    expect(beside.map((rule) => rule.media.mediaText)).toEqual(['(min-width: 700px) and (pointer: coarse)']);
  });
});
