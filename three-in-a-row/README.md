# Three in a Row

A board game with nothing hidden: a grid, two seats, and a board that takes
clicks.

Two seats take turns marking an empty square of a three by three grid. The
first to mark a whole row, column or diagonal wins; a full grid with no line is
a draw.

## What it shows

- **A game with no deal.** Every game starts from the same empty grid, so
  `create` ignores the seed. That is allowed when nothing is shuffled or rolled.
- **A draw.** `terminalValue` gives each seat 0.5 when the grid fills with no
  line, and `score` does the same.
- **A move in words.** `describeAction` writes the line in the move log, such as
  "Ada takes the centre". It is optional, and always worth declaring.
- **Tests of the rules themselves.** `engine/src/cartridge.test.ts` checks wins,
  draws and legal moves beside the conformance run: a cartridge can conform and
  still play the wrong game.
- **A board that takes clicks.** `board/board.ts` draws the grid as nine
  buttons, each named for a screen reader, and only the seat to move can press
  an empty one.

## Run it

With the CLI installed (`npm install -g nowplay`):

```sh
npm install
nowplay validate
npm test
nowplay dev
```

## Make it yours

Make the grid four by four with four in a row to win, and run `npm test`. The
fingerprint test fails: the game plays differently, so add one to
`rulesVersion` in `engine/src/cartridge.ts` and pin the new fingerprint it
prints.
