# Counter (React)

The counter game, with its board in React: function components, and a board
that joins the frame protocol once and renders every view it is sent.

The rules are the counter starter's. The count starts somewhere
from 0 to 9, set by the seed. Two seats take turns adding one or two to it, and
whoever brings it to 20 or past wins.

## What it shows

- **A React board.** `board/board.ts` joins the host once, outside any
  component, and renders `board/Counter.tsx` with each `view` it receives, using `flushSync`, so the page
  is drawn before the board reports its height. React only draws: the frame
  protocol never waits on an effect.
- **React as the board's own dependency.** `board/package.json` lists `react`
  and `react-dom`, and `@types/react` and `@types/react-dom` as
  `devDependencies`. The platform installs the board's dependencies from npm,
  as `nowplay dev` does.
- **JSX with no `import React`.** The platform compiles `.tsx` for React's
  automatic runtime. `board/tsconfig.json` says `"jsx": "react-jsx"` so the
  typecheck agrees.
- **The same rules as the counter.** `engine/` is the counter starter's.

## Run it

With the CLI installed (`npm install -g nowplay`):

```sh
npm install
nowplay validate
npm test
nowplay dev
```

## Make it yours

Split `Counter` into components, keep state in hooks, or swap the buttons for a
component library: anything that runs in the browser and installs from npm
without an install script. Keep the shape: one `joinHost`, and a render from
its `view` handler.
