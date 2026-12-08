# NowPlay starters

Finished games to start from, for [NowPlay](https://nowplay.gg). Each one
conforms to the cartridge contract, passes its own tests, and has a board you
can play on your own machine.

| Starter | What it shows |
|---|---|
| [Counter](counter/) | The smallest game that conforms: the required core, a deal from the seed, and a board with two buttons. |
| [Counter (React)](counter-react/) | The counter, its board in React: function components, JSX, and the frame protocol joined once and rendered from each view. |
| [Three in a Row](three-in-a-row/) | A board game with nothing hidden: a draw, describeAction, evaluate, a ladder, a feat, slow play, tests of the rules, and a board that takes clicks. |
| [Hearts](hearts/) | A card game that hides its hands: four seats, a simultaneous pass, a sampler, variants, a tutorial, a ladder, feats, and a board on the card kit. |

## Use one

```sh
npm install -g nowplay@0.5.0
git clone https://github.com/NowPlay-GG/nowplay-starters
cd nowplay-starters/counter
npm install
nowplay validate
npm test
nowplay dev
```

Each starter is what `nowplay init` scaffolds, with the starter's files
written over it, and depends on `@nowplay/sdk` ^0.5.0.

## Submit one as your own

Copy its directory, give it an id of yours (`"id"` in `nowplay.json`),
then run `nowplay validate`: it names each other place the id is written,
the cartridge and the package names, and what to change each to. Then run
`npm test`: the fingerprint `engine/src/cartridge.test.ts` pins changes
with the id, since the deals it plays are the id's, so pin the one it prints
and leave `rulesVersion` as it is. Submit once it conforms.

The guides are at [developers.nowplay.gg](https://developers.nowplay.gg).
`nowplay mcp` serves every starter to your coding agent as
`nowplay://starters/<name>`.

These starters are written from the toolkit each time it is published to npm,
so a change made here is replaced at the next release.

MIT licensed: see [LICENSE](LICENSE).
