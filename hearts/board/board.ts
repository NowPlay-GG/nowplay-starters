/**
 * Hearts' board, on the frame protocol. The table is `src/Board.svelte`,
 * drawn with `@nowplay/cards`; it joins the host itself, so this only mounts
 * it. The platform's board host and `nowplay dev` build this page with Vite,
 * the same way (`boardBuild` in the CLI).
 */
import { mount } from 'svelte';
import Board from './src/Board.svelte';

mount(Board, { target: document.body });
