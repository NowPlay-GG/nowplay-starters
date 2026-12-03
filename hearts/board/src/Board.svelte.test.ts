/**
 * The table, mounted: what a player sees once the host hands the board a view.
 * The decisions are `table.ts`'s and tested there; this is the drawing.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FRAME_PROTOCOL, type FrameView } from '@nowplay/sdk';
import { heartsCartridge } from '../../engine/src/cartridge';
import { create } from '../../engine/src/engine/rules';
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
function deal() {
  const state = create(7);
  const view: FrameView = {
    seq: 1,
    view: heartsCartridge.getStateForSeat!(state, 'P1'),
    seat: 'P1',
    interactive: true,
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
