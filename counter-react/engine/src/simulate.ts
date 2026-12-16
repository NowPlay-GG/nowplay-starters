/**
 * What `nowplay simulate` plays: 100 games of your default variant, the
 * rollout bot in every seat, until you say otherwise. To tune the game, add
 * `games`, `lineup`, `params` and `metrics` here, and give the type your
 * position and move, as `SimulateConfig<YourState, YourMove>`
 * (node_modules/@nowplay/sdk/dist/docs/bots-and-par.md, or nowplay://docs/bots-and-par, "Simulating a game").
 */
import type { SimulateConfig } from '@nowplay/sdk';

export default {} satisfies SimulateConfig;
