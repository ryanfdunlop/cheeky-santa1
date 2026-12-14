# Cheeky Santa live call

A paper cut-out Santa video call page. Voices and brain run on an ElevenLabs agent. No keys are stored here.

Live page: https://ryanfdunlop.github.io/cheeky-santa1/

## Swapping in new animation

All the art lives inside `<div id="artSlot">` in `index.html`. To use a new animation, replace the svg in that div
with your own markup (canvas, Lottie, Rive, video, anything) and, before the main script, define:

```js
window.SantaArt = {
  mouth(who, shape) {},  // who: "santa", "mrs", "rusty"; shape 0 closed, 1 small, 2 mid, 3 wide, 4 round
  wiggle(who) {},        // small bounce while that character talks
  rudolph(action) {},    // "nod", "shake" or "blink"
  rest() {}              // everyone idle, mouths closed
};
```

Anything left out falls back to the paper cut-out art (and does nothing if that art was removed).
The call screen, captions, settings and the ElevenLabs call do not depend on the art.

## North Pole V4 (painted cast)

Turned on per phone in the gear menu (Painted V4), or with `?v4=1` (and `?v4=0` to turn it off). Off by default, so the paper art keeps working.

- `northpole/northpole.js` is the live renderer, loaded only when V4 is on. Art is the V4 package converted to WebP (4.7 MB instead of 28 MB). The eggnog row is a separate file that only loads on adult calls.
- `studio/` is the original V4 debug studio with the PNGs, for checking art. It is not linked from the call.
- `agent-prompt.md` is the ElevenLabs agent prompt as last set.
- Audience (Settings, "Who's on the call?"): Under 9, Family and 9 to 17 are remembered. 18+ and Adults Only X need a tap to confirm, last for one call only, and their instructions are sent only during that call.
- Who's on the line: Santa, Mrs. Claus, Rusty or Rudolph ring you, or "Call the North Pole" gets Twinkle the operator. The page passes the first line as the `opening` dynamic variable.
- Agent tools used by V4: `react` {character, expression, durationMs}, `snack` {item, character}, `rudolph` {action}.
- Longest call: 3, 5 or 10 minutes. Santa gets a nudge to say goodbye 25 seconds before the end. The agent itself also stops at 600 seconds.

Window API: `NorthPole.setup({character, tier, location, snow, ambience, intensity})`, `cue(turn, expression, ms)`, `level(turn, 0..1)`, `action(turn, snack)`, `interrupt()`, `end()`, `options()`.

## Sound design

`northpole/sound.js` (window.NPSound) makes every sound in the browser with WebAudio, so there are no sound files to download and nothing borrowed.

- Ringtone: an original bell phrase over sleigh bells, in a different key for each caller.
- Rooms: each of the nine rooms has its own background (fire, workshop, bakery, stable, rooftop wind and sleigh bells, and so on). It drops back while a voice is speaking.
- Switchboard: calling the North Pole plays rotary pulses and a ringback tone, Twinkle's line has relay clicks and hum, and a patch-through sound plays when she hands the call to someone.
- Settings, "Sound effects": on or off, volume, and Test. Saved on the phone as `santa.sfx` and `santa.sfxOff`.

The page calls it through `snd(...)` in `index.html`, which does nothing if the script is missing.

## Christmas Eve art pack (expressions, toasts, gift pictures, flyby)

Built from the "North Pole V4, Christmas Eve and gifts" pack by `tools/build-art.py` (run it against the unzipped pack). The pack itself, its demo page, full size sheets and sample voice are not in this repository.

- Faces: `northpole/<who>-face.webp` holds nine mouth shapes and nine eye states per actor, already fitted to the head the renderer draws and cut to a soft mask. The page sends the shape of each letter as the voice plays it (`NorthPole.viseme(turn, 0..8)`); the voice level is the fallback. Eyes glance, blink and lift the brows on loud syllables.
- Rudolph: `rudolph-turns.webp` (idle head turns, one at a time and back through straight) and `rudolph-fly.webp` (the gallop frames `NorthPole.fly` was already waiting for).
- Toasts: `NorthPole.toast(turn, name)` plays lift, cheers, sip, cheers, lift. `cheers-<who>.webp` has the cocoa and milk rows. The rows with alcohol are separate files in `northpole/adult/` and are only requested on an unlocked 18+ call. A toast starts when the cast says cheers (or through the optional `cheers` client tool) and waits for the end of the line.
- Gift pictures: `northpole/props.json` is the fixed list (107 items, one small picture each in `northpole/props/`). Words from the call are matched against it and one picture shows beside the speaker for about three seconds. Repeats are held back for 30 seconds. The GTA VI case shows on the 9 to 17 audience and up, never on the little-kid or family settings. The 10 adult items live in `northpole/adult/` and are only fetched on an unlocked 18+ call; they are dropped when the audience goes back down or the call ends. These are public static files, so this keeps adult pictures off kids' calls, it does not make them secret.
- Christmas Eve (Settings): Off, Leaving soon (Santa answers but has to go and deliver), In the air (the first call to Santa shows the sleigh crossing the sky, then Mrs. Claus takes the call in her kitchen; after that Santa is hidden and his calls go to her until "Play the sleigh flyby again" or Off). Code in `northpole/eve/`. Santa's radio line is `northpole/eve/santa-line.mp3`, recorded with his own ElevenLabs voice; without that file the flyby plays with bells and subtitles only.
- Tests: `node tests/test-eve.cjs` (the pack's state test) and `tests/app-test.js` (the real page in an emulated phone with a stand-in for the ElevenLabs call).

## Studio 7.3 rig (behind a switch)

`northpole/rig.js` is the character rig from North Pole Studio 7.3 (it began as Santa Studio v5), ported for calls.
The paintings are warped on a WebGL mesh (brows, cheeks, lip corners, jaw, beard, ears), the eyelids slide over the
eye, and the lips make each word's shapes. It covers Santa, Mrs. Claus, Rusty and Rudolph and uses the art already in
`northpole/`.

- Switch: Settings, New cast animation (test). Or open the page once with `?rig=1` / `?rig=0`. Off by default.
  Without WebGL, or with the switch off, the classic picture stays.
- `northpole.js` still owns the frame loop, the rooms, the lighting, the nose show and the API. It calls
  `rig.render()` once a frame from `portrait()`; there is no second animation loop and no browser voice.
- Lips: `NorthPole.speech(who, chars, times, end)` gives the rig the letters of a piece of audio and when each is
  heard (the call page does this in `onAlign`). `NorthPole.script(who, text)` is the fallback when no times arrive:
  the rig follows the words by ear. `NorthPole.speech(null)` clears. `NorthPole.rig()` returns its state.
- Moods: the call's mood names are mapped to the studio's in `MOODS` (Santa) and `GUEST` (the others). Rudolph's
  Yes and No, Mrs. Claus's Knowing and Laughing, and Rusty's Laughing and Shocked also start a gesture.
- Treats: Santa's cookie, milk and gingerbread use his own arm and connected glove. Rusty's spiked eggnog (adult
  tiers only, same gate as before) uses the rig; his cookie and milk keep the classic painted frames.
- Rudolph's nose light, glow show and room glow are the existing ones, drawn at the rig's nose position.
- Not ported: the studio's Twinkle switchboard, face fit tool, portrait import, fly preview and demo voice.
- `santa-studio/` is the stand-alone studio page the rig came from.
