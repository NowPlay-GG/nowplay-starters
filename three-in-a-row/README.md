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
- **A house that blocks.** `evaluate` lets the platform's house, which plays
  the daily and the ladder and sets par, see a square that wins and a fork. A
  house without one sees only a win, so it never blocks.
- **A ladder on one deal.** Every rung opens on the same grid, so the three
  rungs differ by their star curves alone, each held under `scoreCeiling`: a
  win is the best any game ends on.
- **A feat.** `fork` goes to the seat whose own move left two winning squares.
  The platform asks it of every seat on every move, so it checks who moved.
- **Slow play.** `listing.supportsAsync` in `nowplay.json` asks for games
  played a move at a time, hours apart, as well as the live table.
- **Tests of the rules themselves.** `engine/src/cartridge.test.ts` checks wins,
  draws, legal moves, the house, par and the feat beside the conformance run: a cartridge can conform and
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
