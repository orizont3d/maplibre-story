# Browser testing

Run `npm install`, then `npm run demo`, and open the printed address. The demo story is synthetic (four capitals on the MapLibre demo tiles).

## The legend draws each entry as the map draws it

1. In a host that plays the layout (the Map Stories examples, `./tools/serve.py 8766`):
   `story.html?story=cluj-napoca/05-vederea-cluj&s=2`: in "Layers and legend" the scan is a short cyan line, the eye an
   orange dot (a square before).
2. `story.html?story=cluj-napoca/16-colaborativ-cluj&s=11`: the boundary is a dashed line; `19-miros-cluj&s=1`: the
   trees in bloom a dot, the rings a line; an area (a park, a flood zone) keeps its square.
3. `story.html?story=cluj-napoca/21-osm-cluj-v6&s=3`: the scene's own rows come first ("My ride, October 2024" a cyan
   line, the unpaved roads dashed), the step's film in the card on a black frame.

## The story page layout ships in the library

1. The demo behaves as before (it does not use the layout).
2. The layout is played by the hosts that mount a scene: the Map Stories examples (`./tools/serve.py 8766`, then
   `story.html?story=cluj-napoca/16-colaborativ-cluj&lang=en`): the cards, Story and Video, the progress dots and
   "Layers and legend" as before, now loaded from `vendor/maplibre-story/layout/`. DevTools Network: no request to
   `vendor/story-page/story-page.js`, `legend.js`, `story-settings.js` or `examples.css`.
3. `npm pack --dry-run` lists `layout/story-page.js`, `layout/legend.js`, `layout/story-settings.js`,
   `layout/story.css` and their `.d.ts`.

## The video closes cleanly when the page goes; one number format for counts

1. The demo behaves as before: the cards, the steps, the video (open, play, Escape closes it, focus goes back).
2. Close the video, scroll the cards and resize the window: no errors in the console, and the wheel zooms the map once the page lets it.
3. `page.destroy()` with the video open, and a `count` on a card and on the video frame, are not in the demo story; the unit tests cover them.

## A #step-N link keeps the reduced motion setting

The demo does not use the story page, so open the viewer: `npm run build`, serve the repo folder (for example `python3 -m http.server 8000`) and open `http://localhost:8000/viewer.html?src=examples/capitals.story.json#step-3`.

- [ ] The page opens on step 3 (Vienna) without a flight from the first step.
- [ ] Without reloading, DevTools, Rendering, "Emulate CSS media feature prefers-reduced-motion: reduce": Next cuts to Rome. Back to "No emulation": Previous flies back to Vienna.

## Effects follow the player's reduced motion setting

The demo has no effect plugin, so `ctx.reducedMotion` is covered by `test/effects.test.ts`. In the demo, check that the player itself is unchanged:

- [ ] "Reduce motion" checked: steps cut, no flight, the lines of step 4 are simply there. Unchecked with the system setting off: the steps fly again.
- [ ] DevTools, Rendering, "Emulate CSS media feature prefers-reduced-motion: reduce" with the box unchecked: the next step cuts; back to "No emulation": the next step flies.

## 0.1.0: player, text list, control, scroll mode

Timed mode (`?mode=timed`, the default):

- [ ] The map opens on Paris; the text list shows four steps, the first marked as current.
- [ ] Play: the camera flies to Berlin, Vienna and Rome; each flight zooms out a little and lands without a jump; the list follows.
- [ ] Pause stops the camera at once; Play continues from the same point.
- [ ] Step 2 makes the countries lighter (fill opacity 0.6); step 3 hides the country labels and brings the fill back; step 4 shows the labels and the geographic lines again.
- [ ] Keyboard only: Tab reaches the skip link, the "Show on map" buttons and the control; with focus in the control or the text column, Left and Right change steps and Space plays or pauses.
- [ ] Screen reader: the control buttons are read with their labels; each step change is announced ("Step 2 of 4: Berlin"); the list is read as an ordered list with the current step.
- [ ] Previous is marked unavailable on the first step, Next on the last.
- [ ] "Reduce motion" checked (or the system setting on): steps cut, no flight.

- [ ] Step 4 (Rome): after the flight, the lines (tropics, equator) fade in over two seconds; Previous then Next plays the fade again; with "Reduce motion" they are simply there.

Scroll mode (`?mode=scroll`):

- [ ] Scrolling the text column changes the step when a step crosses the middle of the screen; scrolling back flies back.
- [ ] With reduced motion, the steps cut.

Checks on the demo page:

- [ ] Lighthouse accessibility at 100, performance noted.
- [ ] axe: 0 serious or critical issues.
- [ ] Contrast: body text and the muted note at least 4.5:1; focus outline visible.
- [ ] No text under 12 px.
- [ ] Narrow window (under 720 px): the map stays on top and the text scrolls under it.
