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
