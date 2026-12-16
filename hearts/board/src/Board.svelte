<script lang="ts">
  /**
   * The Hearts table, drawn from `table()` (src/table.ts), which makes every
   * decision; this file draws, sends moves and answers the host.
   *
   * It owns the frame protocol: the host's views arrive here, each is answered
   * with `presenting` (held a beat for another seat's card, longer for a
   * finished trick), and every sentence for a screen reader goes to the host
   * as `announce`, since a board writes no live region of its own.
   */
  import { CardBacks, CardHand, CardTrick, cardName, type HandState } from '@nowplay/cards';
  import { joinHost, type FrameView } from '@nowplay/sdk';
  import { compareCards } from '../../engine/src/engine/rules';
  import { arrangeAfterPass, freshDeal, holdFor, moveGate, said, table, type TableModel } from './table';

  let frame = $state.raw<FrameView | null>(null);
  let selected = $state<string[]>([]);
  let drawn = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The table as last drawn, so a sentence is said once, when it changes. */
  let prev: TableModel | null = null;
  /** The hand's order as the player sees it, from the kit. */
  let order: string[] = [];
  let hand = $state<ReturnType<typeof CardHand>>();
  /** A pass has just brought cards in, which the kit puts at the end. */
  let passed = $state(false);
  /**
   * A new deal has arrived: a new hand, or a new game on a board the screen
   * keeps mounted (practice's "New game"). The kit keeps the order and the
   * selection of every card id it has seen, so the deal is laid out afresh.
   */
  let dealt = $state(false);
  /** One move a view, however fast the presses; opened by every fresh view. */
  const gate = moveGate();
  /** A move this board sent that no fresh view has answered yet. */
  let sent = $state(false);

  const host = joinHost({
    view(next) {
      // A view is new when its `seq` is, or when the same `seq` brings another
      // position: a screen that starts a new game on a mounted board (practice's
      // "New game", `nowplay dev`'s) numbers the new game's views from 0 again.
      const moved = JSON.stringify(next.view) !== JSON.stringify(frame?.view);
      const fresh = next.seq !== drawn || moved;
      // A move is answered by a new position, or by the seat handed the move
      // again (a refused move). A screen re-posts the same position under a new
      // `seq`, not interactive, while the move is in flight: that answers nothing.
      if (moved || (next.interactive && !next.movePending)) sent = false;
      const hold = holdFor(next, fresh ? -1 : drawn);
      frame = next;
      drawn = next.seq;
      if (fresh) {
        gate.view();
        const t = table(next, sent);
        const sentence = t && said(t, next, prev);
        if (sentence) host.announce(sentence);
        if (t && prev?.phase === 'pass' && t.phase === 'play') passed = true;
        if (t && freshDeal(prev, t)) dealt = true;
        prev = t;
      }
      clearTimeout(timer);
      host.presenting(next.seq, hold > 0);
      if (hold > 0) timer = setTimeout(() => host.presenting(next.seq, false), hold);
    },
  });

  const t = $derived(frame ? table(frame, sent) : null);
  const waiting = $derived(!frame || frame.movePending || sent);
  const need = $derived(t?.canPass ? 3 : 1);
  const ready = $derived(
    !!t && !waiting && selected.length === need && (t.canPass || (t.canPlay && !!t.playable?.includes(selected[0]))),
  );

  function onChange(state: HandState) {
    selected = [...state.selected];
    order = [...state.order];
  }

  // Once a pass resolves: the cards that came in sorted into place, unless the
  // player had arranged the hand themselves.
  $effect(() => {
    if (!passed || !hand || !t?.hand) return;
    passed = false;
    const sorted = arrangeAfterPass(order, t.hand.map((c) => c.id), t.got);
    if (sorted) hand.arrange(sorted);
  });

  $effect(() => {
    if (!dealt || !hand || !t?.hand) return;
    dealt = false;
    hand.arrange(t.hand.map((c) => c.id));
    hand.clearSelection();
  });

  function send() {
    if (!frame || !t || !ready || !gate.send()) return;
    sent = true;
    host.move(t.canPass ? { k: 'pass', cards: [...selected].sort(compareCards) } : { k: 'play', c: selected[0] }, frame.seq);
  }

  const label = $derived.by(() => {
    if (!t) return '';
    if (t.over) return 'Game over';
    if (waiting) return 'Sent';
    if (t.canPass) return selected.length === 3 ? `Pass ${t.direction}` : `Choose ${3 - selected.length} more`;
    if (t.canPlay) {
      const card = t.hand?.find((c) => c.id === selected[0]);
      return card ? `Play the ${cardName(card)}` : 'Choose a card';
    }
    if (t.phase === 'pass') return 'Waiting for the others';
    // This seat's turn on a read-only view, nothing sent (a finished lesson, a
    // replay, a live match reconnecting): no turn to claim.
    return t.seats[0].toMove ? 'Waiting' : 'Waiting for your turn';
  });

  // The height the board needs, whenever it changes.
  $effect(() => {
    const observer = new ResizeObserver(() => host.size(Math.ceil(document.body.getBoundingClientRect().height)));
    observer.observe(document.body);
    return () => observer.disconnect();
  });
</script>

{#snippet chip(s: NonNullable<typeof t>['seats'][number])}
  <p class="chip" class:turn={s.toMove}>
    <span class="name">{s.name}</span>
    <span class="pts">{s.total}<span class="hidden">{' points'}</span></span>
    {#if s.thisHand > 0}<span class="plus">+{s.thisHand}<span class="hidden">{' this hand'}</span></span>{/if}
    {#if s.committed}<span class="passed">passed</span>{/if}
  </p>
{/snippet}

<main class="board">
  {#if t}
    <div class="table">
      {#each t.seats.slice(1) as s (s.seat)}
        <section class="seat {s.side}" aria-label={s.name}>
          {@render chip(s)}
          <CardBacks count={s.cards} who={s.name} vertical={s.side !== 'top'} />
        </section>
      {/each}
      <section class="middle" aria-label="The trick">
        <CardTrick plays={t.trick} />
        {#if t.takenBy}<p class="taken">{t.takenBy} took it</p>{/if}
      </section>
    </div>

    <div class="mine">
      <section class="seat bottom" aria-label={t.seats[0].name}>
        {@render chip(t.seats[0])}
        {#if t.me === null}<CardBacks count={t.seats[0].cards} who={t.seats[0].name} />{/if}
      </section>
      <!-- Kept with no words, so the board's height holds from view to view. -->
      <p class="prompt" aria-hidden={!t.prompt}>{t.prompt || '\u00a0'}</p>
      {#if t.handOver}<p class="note">{t.handOver}</p>{/if}
      {#if t.note}<p class="note">{t.note}</p>{/if}
      {#if t.passing.length > 0}
        <p class="note">Your pass: {t.passing.map(cardName).join(', ')}</p>
      {/if}
      {#if t.hand}
        <div class="hand">
          <CardHand
            bind:this={hand}
            cards={t.hand}
            max={need}
            playable={t.playable}
            interactive={(t.canPass || t.canPlay) && !waiting}
            {onChange}
            announce={(m: string) => host.announce(m)}
          />
        </div>
        <!-- Always here, and never `disabled`: a button that left the page, or
             was disabled, under the player's focus would drop it to the body
             after every move. `send` refuses what `aria-disabled` says. -->
        <div class="actions">
          <button type="button" aria-disabled={!ready} onclick={send}>{label}</button>
        </div>
      {/if}
    </div>
  {:else}
    <p class="prompt">Waiting for the deal…</p>
  {/if}
</main>

<style>
  .board {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-2);
    color: var(--ink);
    font-family: var(--font-b);
    font-size: var(--text-ui);
  }

  .table {
    display: grid;
    /* The top seat spans the table, so its row of backs never squeezes the side seats. */
    grid-template-areas:
      'top top top'
      'left middle right';
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    justify-items: center;
    gap: var(--space-2);
    /* A trick a little under the kit's default leaves the side seats room for a name. */
    --trick-card-w: 3rem;
  }
  .top { grid-area: top; }
  .left { grid-area: left; }
  .right { grid-area: right; }
  .middle { grid-area: middle; display: grid; justify-items: center; }
  /* Stretched to its column, so a long name shortens rather than spilling out of the board. */
  .seat { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; justify-self: stretch; gap: var(--space-1); min-width: 0; }

  .chip {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: baseline;
    column-gap: var(--space-2);
    margin: 0;
    padding: var(--space-1) var(--space-3);
    border-radius: var(--r-full);
    background: var(--bg-raised);
    border: 1px solid var(--line);
    max-width: 100%;
    box-sizing: border-box;
    text-align: center;
  }
  /* The side seats are a phone's narrowest columns: less padding, more name. */
  .left .chip, .right .chip { padding-inline: var(--space-2); font-size: var(--text-ui-sm); }
  .chip.turn { background: var(--accent); color: var(--bg); border-color: var(--accent); }
  /*
   * A narrow seat wraps: the points under the name, and the name over two lines
   * (between words, or inside a long one), so "Alexandra" and "Alexander" are
   * both read whole. Only a name longer than two lines is cut, at its end.
   * The name has no width cap of its own: one would wrap it beside the points
   * ("GallantWalrus9 80 / 181"). Uncapped, the chip wraps first, so a name that
   * does not fit takes the row and the points go under all of it.
   */
  .name {
    font-weight: 700;
    min-width: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }
  .pts, .plus, .passed { white-space: nowrap; }
  .pts { font-variant-numeric: tabular-nums; }
  .plus { font-variant-numeric: tabular-nums; color: var(--coral); }
  .chip.turn .plus { color: inherit; }
  .passed { font-size: var(--text-ui-sm); color: var(--mint); }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  .taken { margin: 0; font-size: var(--text-ui-sm); color: var(--ink-2); }
  .mine { display: grid; justify-items: center; gap: var(--space-2); min-width: 0; }
  .prompt { margin: 0; text-align: center; font-weight: 700; }
  .note { margin: 0; text-align: center; font-size: var(--text-ui-sm); color: var(--ink-2); }
  .hand { width: 100%; }
  .actions { display: flex; justify-content: center; }
  button {
    font: inherit;
    font-weight: 700;
    padding: var(--space-2) var(--space-7);
    border-radius: var(--r-full);
    border: 0;
    background: var(--accent);
    color: var(--bg);
    cursor: pointer;
  }
  button[aria-disabled='true'] { background: var(--bg-raised); color: var(--ink-3); cursor: default; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  /*
   * Wide and short, as a phone held sideways: the table beside the hand, so
   * the board needs the height of one of them rather than both. That is any
   * touch screen 700px wide or more, so a tablet too; with a mouse, the hand
   * sits under the table, as at any card table. The frame is as tall as the
   * board, so its height cannot tell a sideways phone from a desktop; a finger
   * for a pointer can.
   */
  @media (min-width: 700px) and (pointer: coarse) {
    /* The fan tilts past its box, so the columns keep a hand's width of air between them. */
    .board { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); align-items: center; column-gap: var(--space-7); }
    .table { --backs-card-w: 1.75rem; }
    .hand { --hand-card-max: 4rem; }
  }
</style>
