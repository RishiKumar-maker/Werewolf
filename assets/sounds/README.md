# Sounds

The game asks for the 24 sounds below by name. **No audio files ship yet**: until a file is added here and listed in `manifest.json`, that sound is simply silent (no errors, no failed requests).

## How to add a sound

1. Export the file as **MP3** with the exact filename from the table (the extension is `SOUND_EXT` in `js/data/soundmap.js` if you prefer another format that every browser plays).
2. Put it in this folder (`assets/sounds/`).
3. Add its name (without `.mp3`) to the list in `manifest.json`, for example `{ "sounds": ["ui_tap", "thunder"] }`.
4. Open the game with `?sfx=1` to see every sound request and whether it played.

## Format and levels

- Mono or stereo, 44.1 kHz, about 96-128 kbps. One-shots start within 10 ms of the first audible sample (trim the silence).
- Loudness: keep one-shots around -18 to -14 LUFS with peaks under -1 dBFS; the game sets the final level per sound (`SOUND_INFO` in `js/data/soundmap.js`) and the player's master volume and mute.
- **Loops** (`rain_loop`, `ambience_day`, `ambience_night`) must repeat without a click or a gap. MP3 adds padding at the ends, so trim and test the loop point; they fade in and out over about 1.2 s when the scene changes.
- Keep the whole folder small: about 2.5 MB in total, so the first load stays under the 8 MB budget.

## Every expected file

| File | Type | Length | Mood | Played when |
| --- | --- | --- | --- | --- |
| `ui_tap.mp3` | one-shot | 0.05-0.12 s | soft wooden tick, a fingertip on a polished table | any button press (primary buttons play ui_confirm instead) |
| `ui_confirm.mp3` | one-shot | 0.15-0.3 s | warm two-note chime, gentle and final | a primary button press (Play Solo, Start, Confirm) |
| `ui_error.mp3` | one-shot | 0.2-0.35 s | dull low knock, not harsh | the game rejects an action (for example voting twice) |
| `role_reveal.mp3` | one-shot | 1.5-2.5 s | a paper card turned over under a low string swell | the role cards appear at the start of a game |
| `candle_snuff.mp3` | one-shot | 0.6-1.0 s | a quick puff and a hiss of smoke | a player dies and their candle goes out |
| `candle_light.mp3` | one-shot | 0.5-0.9 s | a match strike and a flame catching | the candles are lit at the start of a game |
| `thunder.mp3` | one-shot | 2.5-4 s | distant rolling thunder, deep and soft-edged, not a crack | lightning at dawn, and now and then in the menu storm |
| `rain_loop.mp3` | loop | 20-40, seamless s | steady rain on tall windows | under every ambience state, at different levels |
| `ambience_day.mp3` | loop | 30-60, seamless s | quiet manor: a ticking clock, a low fire, muffled wind | room tone by day, in the lobby and during discussion |
| `ambience_night.mp3` | loop | 30-60, seamless s | darker room tone: creaking timber, distant wind, a faint drone | room tone at night and behind the main menu |
| `heartbeat.mp3` | one-shot | 1.0-2.0 s | two slow muffled beats, tense | you are the accused and it is your defense |
| `sign_point.mp3` | one-shot | 0.2-0.4 s | a swish of sleeve and one soft knock on the table | someone points at a seat |
| `sign_slam.mp3` | one-shot | 0.4-0.8 s | a fist on heavy wood, plates rattling | someone slams the table |
| `sign_generic.mp3` | one-shot | 0.15-0.3 s | a small cloth rustle | any other sign (nod, shrug, thumbs up, ...) |
| `nomination.mp3` | one-shot | 0.6-1.0 s | a single low bell | a guest is accused |
| `gavel.mp3` | one-shot | 0.4-0.7 s | one wooden gavel strike | an accusation is agreed and goes to defense |
| `token_slide.mp3` | one-shot | 0.2-0.4 s | a wooden token sliding across the table | a vote is cast |
| `vote_reveal.mp3` | one-shot | 1.2-2.0 s | tokens flipping one after another, rising tension | the votes are revealed |
| `death_sting.mp3` | one-shot | 1.5-2.5 s | a low dissonant string note, fading | a player is eliminated or killed |
| `shot.mp3` | one-shot | 0.6-1.2 s | one flintlock pistol shot with a short echo in a hall | the Sheriff fires |
| `win_good.mp3` | one-shot | 3-5 s | a warm resolving chord, dawn light, relief | game over, Good wins |
| `win_evil.mp3` | one-shot | 3-5 s | a slow minor chord, candles guttering, cold | game over, Evil wins |
| `tablet_open.mp3` | one-shot | 0.3-0.5 s | a soft glassy slide, the tablet waking | the tablet opens |
| `tablet_close.mp3` | one-shot | 0.2-0.4 s | a quieter reverse of tablet_open | the tablet closes |

## Ambience states

| State | Beds that play (level) | Where |
| --- | --- | --- |
| `menu` | `rain_loop` (0.5), `ambience_night` (0.45) | main menu |
| `day` | `rain_loop` (0.35), `ambience_day` (0.5) | lobby, solo setup, every phase except night |
| `night` | `rain_loop` (0.55), `ambience_night` (0.5) | the night phase |
