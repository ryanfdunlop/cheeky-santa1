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

## TV party mode

Settings, "Party mode on the TV" (or `?tv=1` / `?tv=0`). The phone mirrors its screen to the TV with Android's own Cast, Screen Cast or Smart View, and the page lays the call out sideways: painting on the left, big captions on the right, a green "Your turn" light, small controls. The phone stays the mic and the buttons.

- `party.css` and `party.js` hold all of it. The layout only applies when party mode is on and the screen is sideways (`body.tv`).
- Turning it on asks for full screen and locks the phone sideways. Enter, Answer and Call do the same if full screen was left.
- Echo guard (on by default in party mode): the mic closes while a character talks and reopens 1.2 seconds after, because a mirrored TV plays sound late and the cast would hear itself. `party.js` does this by wrapping `Conversation.startSession`, so the call code is untouched.
- No Cast receiver app, no second device and no server are involved. Chrome on Android cannot send a plain web page to a Chromecast by itself, which is why this uses screen mirroring.
