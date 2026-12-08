/**
 * Counter's board, in React: the page's entry, which `index.html` loads.
 *
 * The host sends a `view` whenever the position changes; the board renders it
 * and sends back a `move`. The board is never trusted: the platform checks
 * every move it sends, like any other player's.
 *
 * React only draws (`Counter.tsx`). The frame protocol is joined here, once,
 * outside any component, and each view is rendered from its handler, so
 * nothing depends on when an effect runs.
 */
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { joinHost } from '@nowplay/sdk';
import type { CounterMove } from '../engine/src/engine/types';
import { Counter } from './Counter';

const root = createRoot(document.getElementById('board') as HTMLElement);
const onMove = (move: CounterMove) => host.move(move);

const host = joinHost({
  view(frame) {
    // Rendered synchronously, so the page is drawn before its height is measured.
    flushSync(() => root.render(createElement(Counter, { frame, onMove })));
    // Nothing animates, so every view is shown the moment it arrives.
    host.presenting(frame.seq, false);
    host.size(document.documentElement.scrollHeight);
  },
});
