# Dinner at Blackwood Manor

A candlelit murder-mystery game for 4 to 8 players. One of the guests is a killer. Play alone against bots, or host a room and invite friends on their own phones or computers. It runs in the browser: no install, no account, no build step.

## Play

1. Open the site. On a phone or tablet turn the device sideways (the game asks for landscape).
2. **Play Solo** starts a game against bots. **Host Game** makes a room and shows a 5-letter code and a link. **Join Game** takes a code (or open the shared link). **How to Play** explains the goal, the night and day cycle, the signs and every role.
3. In a room the host picks the roles, the pace and how many bots fill empty seats, then starts the game when 4 or more guests are seated.

## Run it on your own computer

The game uses ES modules, so open it through a web server, not by double-clicking the file:

```
python3 -m http.server 8000
```

Then visit `http://localhost:8000/`.

## Put it on GitHub Pages

1. Push the repository to GitHub.
2. Settings, Pages, "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Wait a minute and open the address Pages shows. The game only uses relative paths, so it also works from a sub-path such as `https://name.github.io/blackwood/`.

There is nothing to build. Three.js and PeerJS come from pinned CDN versions (`three@0.160.0`, `peerjs@1.5.4`).

## Multiplayer notes

- The host's device runs the game and keeps the secrets. Guests only receive what their own role may know.
- Connections use PeerJS (WebRTC) with its free public signaling server and no TURN relay. If a guest cannot join, try the same Wi-Fi or a phone hotspot.
- Keep the host's screen on. A computer makes the best host. If the host leaves, the game ends.
- A guest who drops out is replaced by a bot after a while. Reopening the same tab takes the seat back.

## URL parameters

| Parameter | Effect |
| --- | --- |
| `join=CODE` | Opens Join Game with the code filled in |
| `quality=low` `med` `high` | Forces a graphics tier (otherwise the Settings choice or the automatic probe) |
| `scene=1` | Shows only the 3D room with test controls |
| `perf=1` | Live FPS and renderer numbers, plus a tier test with a copyable report |
| `sfx=1` | Lists every sound request and whether it played |
| `debug=1` | Turns on the developer switches below and the `window.__...` handles |
| `players=4..8` | Number of seats in a solo game |
| `role=<Name>` | Forces your role (needs `debug=1`) |
| `seed=<n>` | Repeats the same game |
| `fast=1` | Timers run 4 times faster (3 seconds at least) |
| `speed=1` `2` `4` | Game speed multiplier |
| `reveal=1` | Shows every role |
| `tm=1` | The older text-only game screen |

## Settings

Menu, Settings: your name, graphics quality (Auto, Low, Medium, High), look sensitivity, UI scale, reduced motion and mute. Auto starts on Medium, measures the frame rate for a few seconds and settles on High or Low if that suits the device better.

## Replacing assets

The game builds every model and texture in the browser. You can override them:

- `assets/manifest.json` lists the optional files that exist. Add a file to the folder, list it, reload.
- `assets/models/`: `room.glb`, `chair.glb`, `candle.glb`, `tablet.glb` replace the built-in versions. `avatar.glb` replaces the figures and must have one skinned mesh named `Body`, materials named `Skin`, `Outfit`, `Accent` and `Hair`, the standard bones and the 13 animation clips. Open `tools/export-models.html` to download the built-in models as a starting point and to check an `avatar.glb` against these rules. `?scene=1&perf=1` shows `Avatars: glb` when yours is in use.
- `assets/sounds/`: no sound files ship yet. `assets/sounds/README.md` lists the 24 files the game asks for, how long each should be and how it should feel. Add the file, list its name in `assets/sounds/manifest.json`, and it plays. Open `?sfx=1` to see each request.

## Tests and checks

Serve the folder and open these pages. Each prints PASS or FAIL per test.

| Page | Covers |
| --- | --- |
| `tests/engine.test.html` | rules, night and day, bots, sessions |
| `tests/scene.test.html` | the 3D room, camera, avatars, votes, effects |
| `tests/ui.test.html` | HUD, tablet, setup, settings, game over |
| `tests/net.test.html` | multiplayer protocol, host, client, privacy, game hand-over |
| `tests/lobby.test.html` | the lobby |
| `tests/quality.test.html` | quality tiers, dust, wisps, bloom, performance overlay |
| `tests/menu.test.html` | main menu, How to Play, menu backdrop |
| `tests/audio.test.html` | sound engine and hooks (add `--autoplay-policy=no-user-gesture-required` to your browser to include the real playback check) |
| `tests/audit.test.html` | the audit rules |

`tools/audit.html` crawls the whole site and checks it against the project rules: no file over 250 lines, no `innerHTML` with user text, no `eval`, storage only for settings, name and rejoin token, pinned CDN versions, one-line comments, and files that are missing or unused. Run it before every release and paste the report if something fails.

## Folders

```
index.html       page shell and import map
css/             styles per screen
js/core/         renderer, viewport, settings, screens, quality tiers
js/data/         all text (strings.js), the sound map
js/engine/       the game rules (no browser code)
js/session/      starts and runs a solo game
js/scene/        the 3D room, avatars, effects, tiers, bloom
js/ui/           menu, HUD, tablet, lobby, setup, settings
js/net/          host, client, protocol, privacy audit, bots
js/audio/        sound engine and hooks
assets/          optional models and sounds
tests/ tools/    test pages, audit, model export
PROGRESS.md      build log and decisions
```

## Before you release

- Run `tools/audit.html` and fix every FAIL.
- Open every test page.
- Check the game at 640x360, 844x390, 1180x820 and 1920x1080, with touch and with a mouse.
- Play a full solo game and a full game with at least four devices. Look for errors in the browser console.
- Confirm the first load is under 8 MB and that Medium holds 60 frames per second on a mid-range phone (`?perf=1`).

## Credits

Built with Three.js and PeerJS. Every model and texture is generated in your browser.
