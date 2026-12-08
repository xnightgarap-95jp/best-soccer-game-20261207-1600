# Harbor Kickoff

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/xnightgarap-95jp/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/xnightgarap-95jp/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete 5-a-side soccer game for the [best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600): Harbor Reds vs North Blues at Harbor Park, played offline in a desktop browser from static files — no network, no build step.

## The match

Two 60-second halves on a marked pitch: centre circle, penalty boxes, six-yard boxes, corner arcs, and a goal at each end. The scoreboard shows the score, the clock and the half; at 02:00 the full-time screen shows the result. Kickoff, half time, goals and goal kicks all reset the play the way a real match does.

## How it plays

- **Move** with WASD or the arrow keys. The player with the yellow ring is yours.
- **Pass** with X, or click a teammate — the dotted lane shows the best receiver. Passing beats chasing: a good pass opens the defence.
- **Shoot** by holding SPACE to charge the shot, aiming with the mouse; a charged shot rises off the grass. A tired shooter hits it softer.
- **Sprint** with SHIFT — it drains stamina, and tired legs run slower.
- **Press**: the AI hunts the ball carrier, cuts passing lanes, and its keeper tracks the ball and rushes out. Win the ball back shoulder-to-shoulder.
- **Q** switches the player you control, **P** pauses, **R** restarts after full time.

A goal sets the crowd jumping, fires confetti over the goal, and sounds the cheer; the scorer's name is on the banner.

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Open the page in desktop Chrome and press ENTER to kick off. Screenshots are staged, deterministic renders of the game's own code (`game/src/shots.js`, `?shot=start|play|goal|end`).

## Structure

| File | Job |
| --- | --- |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `game/src/config.js` | Every tuning number: pitch, teams, speeds, stamina |
| `game/src/match.js` | The match: clock, score, possession, passing, shooting, kickoffs |
| `game/src/physics.js` | Ball and player movement, tackles, goal detection |
| `game/src/ai.js` | Pressing, marking, goalkeeping, attacking runs, pass choice |
| `game/src/crowd.js` | The stands and the goal celebration |
| `game/src/render.js` | All canvas drawing: pitch, teams, ball, scoreboard, overlays |
| `game/src/shots.js` | Deterministic screenshot scenes |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/audio.js` | Synthesised kicks, whistle and crowd (WebAudio, no files) |
| `game/src/random.js` | Seeded RNG for deterministic scenes |
| `game/src/main.js` | Boot and frame loop |

## License

MIT — see [LICENSE](LICENSE).
