# Hearts

A card game that hides its hands, and the whole contract: this is the Hearts
NowPlay runs, as it runs it.

Four players, no partners. Each hand starts with a pass of three cards, left,
right, across, then a hand with no pass. The two of clubs leads the first
trick, and no heart or queen of spades may be played to it; after that you
follow suit if you can, and hearts cannot be led until one has been discarded
on another suit. Every heart is a point and the queen of spades is thirteen. Take all
of them and you shoot the moon: everyone else takes 26 instead. The game ends
when someone reaches 100, and the lowest score wins.

## What it shows

- **Hidden information.** `getStateForSeat` serves each seat its own hand and
  every other seat's count, `sample` deals the cards a seat cannot see so the
  bots can think without cheating, `publicAction` keeps a pass sealed, and
  `revealedInFull` says when a finished game has shown every card. Its twin,
  `engine/src/twin.ts`, which `nowplay validate` holds every view and sample
  to, is what catches a sampler that forgets to redraw something.
- **Seats that act at once.** The pass is `simultaneous`: all four seats choose,
  and nobody sees a pass until every seat has made one.
- **Four seats.** `seats.ts` maps the platform's `P1` to `P4` to the rules'
  players, and `seats.test.ts` holds the mapping to one seat per side.
- **Lowest wins.** `score` negates the penalty points, because higher is always
  better to the platform, and `formatScore` prints them back as "43 points".
- **Two rule sets.** `variants.ts` declares the game to 100 and a single hand,
  and `shortForm` makes the hand what the daily and a duel deal.
- **A judged position.** `evaluate` weighs a seat's total against the table's
  and what its hand is likely to take, which is how the bots choose a pass.
- **The extras.** `tutorial.ts` walks a first hand, `ladder.ts` is four
  single hands against named opponents, and `feats.ts` detects shooting the moon, a
  clean hand and slipping someone the queen.
- **A board on the card kit.** `board/` draws the table with `@nowplay/cards`
  in Svelte, and keeps every decision in `board/src/table.ts`, which its tests
  check. `Board.svelte.test.ts` mounts the table; `svelte-check` typechecks the
  component and `nowplay test` runs both, `.svelte` files compiled.

## Run it

With the CLI installed (`npm install -g nowplay`):

```sh
npm install
nowplay validate
npm run typecheck --workspaces   # tsc over the engine, svelte-check over the board
npm test --workspaces            # the engine's tests and the board's
nowplay dev
```

## Make it yours

Change the pass, the points or the target in `engine/src/engine/rules.ts`, or
add a variant, and run `npm test`. The fingerprint test fails: the game plays
differently, so add one to `rulesVersion` in `engine/src/cartridge.ts` and pin
the new fingerprint it prints. If you publish your version, give it a name of
its own (the IP policy guide says why).
