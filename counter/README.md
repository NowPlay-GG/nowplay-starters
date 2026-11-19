# Counter

The smallest game that conforms: the required core of the contract, and nothing
else.

The count starts somewhere from 0 to 9, set by the seed. Two seats take turns
adding one or two to it, and whoever brings it to 20 or past wins.

## What it shows

- **The required core.** `engine/src/cartridge.ts` declares every member a match
  cannot run without, and leaves the rest to the platform.
- **A deal from the seed.** `create` starts the count at `seed32(seed) % 10`, so
  the same seed deals the same game every time.
- **Nothing hidden.** Every field of the position is public, so the cartridge
  says `perfectInformation: true` instead of serving each seat a view.
- **A pinned rules version.** `engine/src/cartridge.test.ts` pins the
  fingerprint of how the game plays beside `rulesVersion`.
- **A board in plain TypeScript.** `board/board.ts` draws the count and a button
  for each legal move, and only the seat to move can press them.

## Run it

With the CLI installed (`npm install -g nowplay`):

```sh
npm install
nowplay validate
npm test
nowplay dev
```

## Make it yours

Change `GOAL` in `engine/src/engine/rules.ts`, or let a move add three, and run
`npm test`. The fingerprint test fails: the game plays differently, so add one
to `rulesVersion` in `engine/src/cartridge.ts` and pin the new fingerprint it
prints.
