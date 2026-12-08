/**
 * Hearts' twin: the same position with every card `viewer` cannot see dealt
 * again, written without `sample`. `nowplay validate` holds every view,
 * evaluate and sample to it, and so does the platform's run of it.
 */
import type { SeatId } from '@nowplay/sdk';
import { playerOf } from './cartridge';
import { compareCards } from './engine/rules';
import { PLAYERS, type HeartsState } from './engine/types';

/** Every hidden card dealt again among the seats `viewer` cannot see, keeping each seat's count. */
export default function twin(raw: unknown, viewer: SeatId | null, rng: () => number): HeartsState {
  const state = raw as HeartsState;
  const me = viewer === null ? null : playerOf(viewer);
  const hidden = PLAYERS.filter((p) => p !== me);
  const opening = state.phase === 'play' && state.trickNo === 0 && state.trick.length === 0;
  let pool = hidden.flatMap((p) => [...state.hands[p], ...state.passing[p]]);
  if (opening && pool.includes('2C')) pool = pool.filter((c) => c !== '2C');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const hands = state.hands.map((h) => [...h]);
  const passing = state.passing.map((h) => [...h]);
  for (const p of hidden) {
    const lead = opening && state.hands[p].includes('2C') ? ['2C'] : [];
    const n = state.hands[p].length - lead.length;
    passing[p] = pool.splice(0, state.passing[p].length);
    hands[p] = [...lead, ...pool.splice(0, n)].sort(compareCards);
  }
  const exchanged = state.exchanged === null ? null : state.exchanged.map((e, p) => (p === me ? e : { gave: [], got: [] }));
  const seed = `x${Array.from({ length: 4 }, () => Math.floor(rng() * 2 ** 32).toString(16).padStart(8, '0')).join('')}` as const;
  return { ...state, hands, passing, exchanged, seed };
}
