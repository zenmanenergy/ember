# Headless match runner

Runs AI vs AI matches with no graphics or network, as fast as the computer allows, from a seed. Used to test the simulation, check balance, measure tick times and replay bugs. It plays the same game as the server: same map from the seed, same command rules, same tick order.

Run it from the repo folder in a Command Prompt:

```
npm run headless -- --ai hard,normal --seed 1234
```

Options (after the --):

| Option | What it does |
|---|---|
| --ai LIST | One entry per player (2 to 8): easy, normal, hard, or idle (a player that does nothing). Default normal,normal |
| --seed N | Map seed. Default: random. With --runs, seeds N, N+1, N+2 ... |
| --runs K | Play K matches and print a summary of each |
| --minutes M | Stop a match after M simulated minutes if nobody has won. Default 45 |
| --every M | Print each player's era, villagers, army, buildings and resources every M minutes. Default 5 for one match, off for several |
| --verbose | With --every, also print what each AI's attack wave is doing |
| --save FILE | Save the match log (map settings and every command with its tick). With --runs, the seed is added to the file name |
| --replay FILE | Replay a saved log with no AI and check it ends exactly the same (same fingerprint) |

For each match it prints the winner and when, when each player reached the Stone era, tick times (average, 99th percentile and worst) and how long the AI took to decide.

It exits with code 1 if a match throws an error, a replay ends differently from the recording, or tick times go over the server budget (10 ms at the 99th percentile).

Examples:

```
npm run headless -- --ai normal,normal,normal,normal,normal,normal,normal,normal --minutes 60
npm run headless -- --ai normal,idle --save match.json
npm run headless -- --replay match.json
```

## Stress test

The worst case the server has to handle: 8 players at full population (150 units each, 1,200 in all), villagers gathering and every army marching to the middle of the map to fight. It measures the whole server tick (simulation plus building and encoding all 8 players' snapshots, as sent over the network) and how much data each player's connection carries.

```
npm run stress
npm run stress -- --seconds 120 --seed 5 --ai normal
```

| Option | What it does |
|---|---|
| --players N | 2 to 8. Default 8 |
| --seconds S | Simulated seconds to run. Default 90 |
| --seed N | Map seed. Default 1 |
| --ai LEVEL | Also run a computer player (easy, normal or hard) for every player, as in a real match |

Every 15 simulated seconds it prints each player's unit count and the tick time, then a summary. It exits with code 1 if the server tick goes over 10 ms at the 99th percentile or a player's average bandwidth goes over 30 KB/s. The first two seconds aren't counted: the test hands out 1,200 orders on the very first tick, which a real match never does.
