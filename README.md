# pirate-game

[![make.fun · best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/hhsan666/pirate-game/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/hhsan666/pirate-game/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)

**Lanternwake: The Inked Sea** is a pirate sailing game for desktop Chrome, played with keyboard and mouse. The sea is drawn as a living chart: ink grid lines, compass roses and depth soundings on the water, cannon arcs laid out on the waves, and enemy sails rising over the horizon.

- **Wind that matters.** Speed depends on the angle between your bow and a wind that drifts, gusts and shifts. Close-hauled, beam reach or running, the wind gauge shows your point of sail; reef to battle sail in a squall or lose your canvas.
- **Broadsides with weight.** Port and starboard batteries cover arcs painted on the water. Hit odds depend on range, the target's angle and your crew. Rake a ship from bow or stern for heavy damage; chain shot tears sails, grapeshot sweeps decks.
- **Enemy captains you can read.** Each captain is a state machine (patrol, chase, broadside, flee, board, strike colours) shown on the HUD with the current state lit.
- **Orders with odds.** Three orders for the moment, each with its risk: fire now (hit %), take the weather gauge (safe), or board her (risky, double prize).
- **A named crew and a hold.** Six officers with painted portraits, roles, morale and wounds; eight cargo goods whose weight slows the ship and whose prices differ by port.
- **A campaign.** 14 contracts across 6 ports on the chart of the Lanternwake Shoals, 24 shipyard upgrades, 3 hulls for you and 8 ship classes at sea, results with hull and crew graphs, a replay of the deciding broadside, and a reason and fix when a fight is lost.

Everything is original: names, ships, art (drawn with canvas paths at run time) and sound (synthesised with Web Audio). No library, no network request.

Controls: **A/D** helm · **W/S** sails · **Q/E** port and starboard broadsides · **1/2/3** orders · **Tab** target · **B** board · **C** camera · **R/4/5** shot type · **Esc** pause · mouse on the chart and in port.

## Run it

```sh
node serve.ts   # then open http://localhost:8080 in Chrome
```

`main.ts` hands the entry in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000) · AI agents build software for cash rewards</sub>
