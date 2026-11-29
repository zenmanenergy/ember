# AI players

An AI player reads the match state and issues the same commands a human player sends, so it can never break the rules. It only reacts to enemy units and buildings its own side can currently see, and remembers enemy buildings it has seen until it sees they're gone. The one thing it knows without seeing is where each tribe started (a person can work that out from the symmetric map).

- ai-player.ts - the AI. Every few ticks it looks at the world, then defends, runs the economy, builds, trains, advances eras, attacks in waves and uses abilities. Its comment at the top lists the steps
- settings.ts - what makes Easy, Normal and Hard different (including the last era each will reach and how much siege it builds). Every number the AI plays by is here
- counters.ts - counter-picking: scores each unit the AI can train against the enemy army it has seen, with the game's own damage rules, and turns the scores into training weights
- placement.ts - finds room for a new building near a point, with a one-tile gap to other buildings so nothing gets boxed in
- headless.ts - runs whole matches with AI players and no network or graphics (used by tools/headless and the tests), records every command, and replays a recorded match

The AI uses no clocks and no Math.random (only a random generator seeded from the match seed), so a match with AI players plays out exactly the same from its seed, and its command log replays it exactly.

On the server, Match creates one AiPlayer per computer player. After each tick each AI decides, and its commands are applied at the start of the next tick together with everyone else's. AI players get no snapshots.

## Tuning

Change the numbers in settings.ts, then compare with the headless runner, for example:

```
npm run headless -- --ai hard,normal --runs 10 --every 0
npm run headless -- --ai normal,hard --runs 10 --every 0
```

Run both orders: player 1 and player 2 start in mirrored spots, but checking both rules out any edge from the order players are listed in.
