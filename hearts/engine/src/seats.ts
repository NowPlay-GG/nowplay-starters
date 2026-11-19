/** Hearts' seats, in the platform's words and the rules'. On its own so the feats can read it without the cartridge. */
import type { SeatId } from '@nowplay/sdk';
import type { Player } from './engine/types';

/** Every seat at this table, clockwise. */
export const HEARTS_SEATS = ['P1', 'P2', 'P3', 'P4'] as const satisfies readonly SeatId[];
export type Seat = (typeof HEARTS_SEATS)[number];

/** `Player` is the rules' word for a side; `SeatId` is the platform's. */
export const seatOf = (player: Player): Seat => HEARTS_SEATS[player];
export const playerOf = (seat: SeatId): Player => {
  const i = HEARTS_SEATS.indexOf(seat as Seat);
  if (i < 0) throw new Error(`no seat ${seat} at a Hearts table`);
  return i as Player;
};
