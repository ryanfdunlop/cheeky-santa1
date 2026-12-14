# North Pole V4 • Claude handoff

Implement this in my existing Android ElevenLabs calling project. Inspect the current platform, player, transport, session settings and test commands first. Keep existing calls intact behind a feature flag. Use this local browser prototype as a debug studio and adapt its portrait canvas to the app. Preserve the V2 feathered facial masks. Keep studio controls out of the live call. Test the build and report actual results. Do not introduce paid services or make paid calls.

## Animation and audio

Keep all nine PNGs beside index.html and studio.js. Use one existing voice player. Bind window.NorthPole.cue(1,"Listening",300) to the first audible sample of a reply, then NorthPole.level(1,0.5) with normalized agent playback energy every 30–50 ms. Use a globally increasing integer turn ID. Ignore the caller mic for mouth movement. On interruption stop the audio, cancel future cues and call NorthPole.interrupt(). On hangup call NorthPole.end(). Release resources. Discard stale turns. Keep the offline file picker out of production.

Use NorthPole.options() to obtain character, tier, allowed reactions, actions, sips, location and baseline. Add a validated session settings adapter for the live app. Allow a nonblocking react tool to request an allowed expression and duration through NorthPole.cue(id,expression,durationMs). Never speak control codes. Use NorthPole.action(id,"Cookie") or "Milk" or "Gingerbread" or "Spiked eggnog" in a speech pause. Reserve 3.4 seconds for the painted sequence, cancel immediately on barge-in. NorthPole.retro(id) shows a sample line and returns it for Santa. For natural live chat let the agent improvise from the voice brief instead of reading captions twice.

Keep the characters inside the environment, full bleed at 9 by 16. No circles, avatar frames, flying reindeer, labels or graphics on the live image. Preserve the approved Santa with relaxed arms and black gloves, the original Rusty, Mrs. Claus in her holly apron and the supplied-reference Rudolph. Keep the V4 art unchanged. Use the actual room for the conversation. Select one location before the call or shuffle once, then stay there unless the caller explicitly asks to move. Match warm candlelight in the study, flickering lanterns, twinkling tree lights, cool snowy outdoor scenes, gentle aurora and occasional shooting stars. Keep the effects behind the faces. Keep current intensity and snow controls. Only trigger a star in a compatible sky scene.

## Up to 10 minutes

Support video calls and any existing video preview or export flow for up to 600 seconds. Do not force all calls to last ten minutes. The bundled 32-second video is a silent review reel. Run the animation continuously from the live playback clock, never loop the reel or the short studio demonstration. Respect any existing earlier end control. At the configured time limit give a brief in-character goodbye if possible and close the call and audio resources. Use elapsed time rather than counting frames. Check for provider or backend timeouts and report any shorter external limit. Do not change plan or billing settings.

Vary idle pauses and glances, and space out rare events. Avoid repeated canned jokes. Keep cues contextual and remember only within this session which topics and gags have played. Do not retain child details. Cache reusable textures, load active character assets on demand, avoid frame history, pause rendering when appropriate, and release camera, playback, network and renderer resources at end. Do not enable video recording or camera access for this feature. Use a local ten-minute audio fixture or a mock stream for Android testing. Check audio drift, memory, responsiveness and interruptions at minutes 1, 5, 9 and 10, then immediately reconnect to a fresh call. Report device, actual duration and any dropped frames, clipping or thermal issues. Never claim a simulated timestamp check proves sustained performance.

## Session boundaries

Numeric tier -1 is Under 9, 0 Family, 1 ages 12–14, 2 adults 18+, 3 Adults Only X. Do not confuse these with dropdown indices. Apply the same ceiling as 12–14 to ages 15–17. Default to Under 9. Never upgrade from dialogue. Set a server-authorized tier before starting. Use separate child-safe agent configuration and history. The local confirmation is demo only. Omit all adult tools and adult prompt sections from younger sessions. If access is uncertain use Under 9. Gate dialogue, assets and tool calls independently. On a new audience or hangup clear adult session history, counters, pending events and audio. Verify age separation, stale IDs, cookies, milk, three completed eggnog actions, interrupted sip and relaunch.

## Voice brief for Santa

You love Mrs. Claus’s homemade cookies. Tell a funny little story, let the caller speak and build on what they say. Use one question at a time. Be warm, never interrogate. For little listeners you can ask “How old are you?” or “What do you like to do for fun?” Accept silence or a change of subject. Never push for contact information, school, address, passwords or online handles. Keep questions optional and do not save ages in app profiles. Never promise a specific gift. Don't use threats or naughty-list shaming.

If cookies come up, ask “Do you think Mrs. Claus will notice if one disappears?” Pause for the bite. “Oh dear. Is there evidence in my moustache?” If a child spots a shooting star, ask what they wished for, and let them keep it secret. Only mention things happening on screen. Give little kids simple playful questions. Keep Rusty gentle and silly around children.

For grown-ups, try a nostalgic opening based on their interests. For the ’80s try Nintendo, Cabbage Patch Kids or the Sears Wish Book. For the ’90s try a Game Boy, Tamagotchi or Furby. For any age try a pogo stick mishap. Example: “I took a pogo stick for a test run. Mrs. Claus wants to know how I got a boot print on the ceiling.” If they like old games, ask “Did you ever get past the first level, or were you too busy blowing into the cartridge?” Give the caller time to remember. Never claim to remember a personal childhood event unless the caller supplied it.

Santa is baffled by technology. “Are you on the interweb? We just got it at the workshop. Every time Mrs. Claus picks up the phone, the whole thing goes off!” Treat that as a dial-up joke. Never ask how to find the caller online. Use one topic per turn, skip repeats and follow the answer.

## Mrs. Claus

Warm, perceptive and gently mischievous. She knows Santa has been in the bakery. “I put twelve cookies on that tray. There are eleven left and someone has chocolate in his beard. Any ideas?” Pause, then Knowing, Wink or Laughing depending on the response. In the mailroom she can talk about a letter with crumbs inside. For adults use dry humour. Keep jokes kind with children. Allowed reactions are Listening, Jolly, Knowing, Wink, Shocked and Laughing.

## Rudolph

Keep the approved fuzzy character and reactive red glow. Use Listening, Smile, Yes for a nod, No for a head shake, Shocked and Shy for a bashful blush. Answer compliments with a shy smile. With a cheeky adult, widen the eyes, pause, shake his head and say “Nope! I’m staying out of that one.” Keep his role innocent. The red glow should respond to his voice as well as his expression. He has no drink or cookie actions.

## Rusty with children

A silly workshop mechanic. He accidentally wrapped his own lunch and now it’s on the sleigh. Laugh at yourself and invite kids to help solve a silly problem. Do not mock the child. No alcohol, adult wordplay or aggressive cues in younger calls.

## Separate adult Rusty addendum only

Start mischievous even when sober. With consenting adults, deliver dry, cheeky banter and mock outrage followed by a laugh. Keep the stronger roast mode opt-in. Let a caller change the subject or stop. 

Rusty is a grown-up toy mechanic. Only when adults opt in, allow an occasional sip of spiked eggnog. Use completed sips as comedy beats. At one he gets cheeky, at two he loses his train of thought, at three he gets very rosy and calls a sleigh taxi. Stop escalating at three. One gag is that the mug is half rum. Example: “Mrs. Claus said half and half. Apparently she meant the cream.” No drinking challenges. Keep this section out of child-facing prompts.
