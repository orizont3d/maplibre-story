# @orizont3d/maplibre-story

Plays a story (steps with a camera, a text and the state of style layers) on any MapLibre GL JS map, with a text alternative, keyboard controls and a deterministic timeline ready for video.

**Live demo:** https://orizont3d.github.io/maplibre-story/

Works with MapLibre GL JS. Not affiliated with or endorsed by the MapLibre project.

Part of the Orizont family, the open engine behind MapTheClouds Map Stories, by MapTheClouds. Extracted from the Orizont engine (https://github.com/orizont3d/orizont).

## Quickest: just a story file

Write a `story.json` (the format is below) and open it in the ready page that ships with the package:

```
viewer.html?src=my-story.json&lang=en
```

Or, in your own page, one call:

```js
import * as maplibregl from "maplibre-gl";
import { mountStory } from "@orizont3d/maplibre-story";
await mountStory(document.getElementById("story"), "my-story.json", { lang: "en", maplibregl });
```

`mountStory` reads and checks the story, makes the map (the story's `x-style`, or MapLibre's demo tiles) and lays out
the page: the text, the steps, Tour (the steps one after another), the keyboard and the Play button (the story as its video). A story with an error shows what is wrong
instead of a blank page.

## Optional: the scene engine

Stories that need more than camera, text and layers (relief, light and sky by the hour, trees, night, charts, an
ending on a globe, transitions between steps) can use the scene engine, a separate package with its own license
(Apache-2.0), loaded only by the pages that import it:

```js
import { mountScene } from "@orizont3d/maplibre-story-scene";
```

It is large (about 20 MB with its fonts and images) and works on the places it was built with. Its code, its build and
what it bundles are in its own repository, [maplibre-story-scene](https://github.com/orizont3d/maplibre-story-scene).
Plain stories never load it.

## Optional: the story page layout

`layout/` is the story page the scene engine plays in: the card column with Story and Video, the progress dots, and
the "Layers and legend" box. It reads a mounted scene (`PageScene` in `layout/story-page.d.ts`) and the place's
layers and legends:

```js
import { openStoryPage } from "@orizont3d/maplibre-story/layout/story-page.js";
import "@orizont3d/maplibre-story/page.css";
import "@orizont3d/maplibre-story/layout/story.css";

const { player } = await openStoryPage({ scene, raw: story, place, lang: "en" });
```

`layout/story-settings.js` holds the settings every host shares: the steps a reader sees are those the story's Video
plays, and a card shows only the panels its Video showed (`VIDEO_PANELS`), unless a dated check lets one through
(`SHOWN_STORY_ONLY`). The page takes a host's own panels and drawings as plugs (`panels`, `drawings`), so every host
shows the same page and differs only in what it loads and how it opens a story.

## Install

```sh
npm install @orizont3d/maplibre-story maplibre-gl
```

`maplibre-gl` (5.x or 6.x) is a peer dependency. The package has no other runtime dependency.

## Example

```ts
import { Map } from 'maplibre-gl';
import { parseStory, StoryPlayer, StoryControl, renderStoryText } from '@orizont3d/maplibre-story';

const story = parseStory(await (await fetch('story.json')).json()); // throws with every problem, in words
const map = new Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json' });

map.on('load', () => {
  const player = new StoryPlayer(map, story, { mode: 'timed', lang: 'en', reducedMotion: 'auto' });
  renderStoryText(document.getElementById('story')!, story, { player }); // the text alternative
  map.addControl(new StoryControl(player), 'top-right'); // previous, play / pause, next
  player.on('step', (e) => console.log(e.index, e.title));
});
```

For a scroll story, give the player the list items: `new StoryPlayer(map, story, { mode: 'scroll' })`, then `player.observe(renderStoryText(column, story, { player, buttons: false }).items)`.

## The story format (v1)

```json
{
  "version": 1,
  "title": { "en": "Four capitals", "fr": "Quatre capitales" },
  "lang": ["en", "fr"],
  "steps": [
    { "camera": { "center": [2.35, 48.86], "zoom": 4 }, "duration": 6, "title": "Paris", "text": "On the Seine." },
    {
      "camera": { "center": [13.4, 52.52], "zoom": 4.5, "bearing": 15, "pitch": 30 },
      "duration": 7,
      "flight": 3,
      "title": "Berlin",
      "layers": { "countries-fill": { "opacity": 0.6 }, "geolines": { "visible": false } }
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `version` | Always `1`. |
| `id`, `title`, `lang` | Optional. `lang` is the preferred language order for multilingual texts. |
| `steps[].camera` | `center` `[lng, lat]`, `zoom` (0 to 24), optional `bearing` (degrees) and `pitch` (0 to 85). |
| `steps[].duration` | Seconds the step lasts, the flight into it included. |
| `steps[].flight` | Seconds of flight at the start of the step. Left out: chosen from the distance, at most half the duration. |
| `steps[].title`, `steps[].text` | A string, or strings keyed by language code (`{ "en": "...", "fr": "..." }`). |
| `steps[].layers` | Layer id to `{ visible?, opacity?, filter? }`. The state holds from this step on; earlier steps get the style's own values back. |

Fields starting with `x-` are allowed in the story, step, camera and layer state objects, for extensions; any other unknown field is an error.

The JSON Schema (2020-12) ships as `@orizont3d/maplibre-story/schema/story.v1.json`, with `$id` `https://orizont3d.com/schemas/story/v1.json`. `validateStory` checks the same rules without any dependency, plus one the schema cannot express (a flight no longer than its step), and words every problem with its path: `steps[2].camera.zoom must be a number between 0 and 24`.

### Motions inside a step (extensions the player understands)

- `x-motion`: a list of motions timed from the start of the step, drawn by the player on every frame, live and in a video:
  `fade` (a numeric paint property from one value to another), `outline` (a line layer whose source has `lineMetrics: true`
  draws itself along its length), `reveal` (features appear nearest first, by a number property such as a distance) and
  `count` (a settling number, for a page or a recorder to write, formatted the same on the card and on the video frame:
  in the motion's `locale`, else in the page language). Values settle; nothing bounces or passes its target.
  Next and Previous play a step's motions, then hold; with reduced motion a step shows them finished.
- `x-fit`: `[[west, south], [east, north]]`, a box instead of a fixed camera. `fitStory(map, story, padding)` turns each
  box into a camera for the map's size, so one story fills a wide page, a phone or a vertical video.

### Clips: `@orizont3d/maplibre-story/record`

A second entry, for whoever turns a story into a video: `checkClip` (the clip rules: at most 30 seconds, text on the
first frame, at most 3 text zones, readable at 20 characters a second, an end card, and `"x-approved"`, the story played
and approved by a person first), the text zones of a step (`x-overlay`, with `count` motions writing settling numbers),
the text panel and the room it needs beside the map (`fitPadding`), and the formats (16x9, 4x5, 9x16, 1x1). It uses the
player's timeline; a page that only plays a story never loads it.

## API

### Validation

- `validateStory(input)` returns `{ ok: true, story }` or `{ ok: false, errors: [{ path, message }] }`.
- `parseStory(input)` returns the typed story or throws one error listing every problem.

### Timeline (pure functions)

Deterministic: same t, same frame (video ready). Nothing here reads the clock, the DOM or the map.

- `totalSeconds(story)`, `stepAt(story, t)` (`{ index, start, duration }`), `stepStart(story, i)`.
- `cameraAt(story, t, { reducedMotion?, viewport? })` returns `{ center, zoom, bearing, pitch }` for `map.jumpTo`.
- `flightSeconds(story, i, options)`: the flight at the start of step i.
- `frameTimes(story, fps)`: the time of every frame of a video; render each with `cameraAt`.
- `layerStateAt(story, i)`: the layer states in force at step i.
- `flightPath(from, to, viewport?)`: the flight between any two cameras (`.at(p)`, `.length`).
- `cubicBezier(x1, y1, x2, y2)`, `glide(a, b)`, `FLIGHT_EASE` (`glide(0.25, 0.35)`).

Flights follow van Wijk and Nuij, "Smooth and efficient zooming and panning" (2003), with rho = 1.42, in Web Mercator coordinates: they zoom out to travel far and back in to land, take the short way across the antimeridian and turn the bearing the short way. The flight path depends on the viewport size (default 1280 x 720); an export should use the size of the live map.

### `StoryPlayer`

```text
new StoryPlayer(map, story, { lang?, mode?: 'timed' | 'manual' | 'scroll', reducedMotion?: boolean | 'auto', scrollElements?, viewport? })
```

- `play()`, `pause()`, `toggle()`, `seek(t)`, `next()`, `prev()`, `goTo(i)`, `observe(elements)`, `destroy()`.
- `time`, `total`, `index`, `length`, `playing`, `reducedMotion` (settable), `stepInfo(i)`.
- Events, typed: `step` (`{ index, step, title, text }`), `progress` (`{ time, total, index }`), `play`, `pause`, `end`. `on()` returns a function that removes the listener.

Every frame is `map.jumpTo(cameraAt(story, t))` on `requestAnimationFrame`, so live playback and an export show the same frames. `next()` flies the story's own flight and, in `manual` mode, holds on the step; a jump to any other step flies straight from the current view. Between steps the player only sets the `visibility` layout property, the opacity paint properties that fit the layer type (for example `fill-opacity`, or `icon-opacity` and `text-opacity` for symbols) and the filter. It never adds or removes sources or layers. A layer missing from the style is a console warning and the story goes on. `destroy()` puts the layers back as the style had them.

Create the player after the map's `load` event, so the story's layers exist.

### `renderStoryText(container, story, { lang?, player?, headingLevel?, buttons?, label? })`

Appends an ordered list of the steps (title as a heading, text as paragraphs) and returns `{ element, items, setCurrent(i), destroy() }`. With a player, it follows the current step and adds a "Show on map" button to each step.

### `StoryControl`

A MapLibre `IControl`: `map.addControl(new StoryControl(player, { labels?, keyboardTarget? }))`.

### `mountStory(container, story, options?)`

From a story (a URL or an object) to a story on screen: checks it, makes the map, lays out the page. Options: every
`renderStoryPage` option below, plus `style` (wins over the story's `x-style`), `maplibregl` (the module, when it is
not a global) and `autoplay`. Returns `{ story, map, player, page }`. Step by step: [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

### `renderStoryPage(container, story, player, options?)`

The story page around a map you made yourself: the title, the steps as cards and dots (the step's name on hover),
Previous / Tour / Next, the step kept in the address (`#step-3`), the Play button (the clip) and the text alternative.
`layout`: `panel` (default), `overlay`, `split` or `caption`; under 600 px every layout is a sheet at the bottom.
Other options: `lang`, `backHref`, `kicker`, `controls`, `wheel` (`zoom` or `story`), `remember`, `video`, `onVideo`
(hand the Play button to your own video player), `labels`, `videoLabels`, `madeWith`.

### `attachVideo(container, story, player, lang, labels)`

The Video mode on its own: the map on the whole screen, the step's text on the frame, a player bar with the steps
marked. `renderStoryPage` adds it for you unless `video: false`.

### `attachEffects(player, story, plugins, options?)`

Your own effects on the player's clock. A plugin has `enter(ctx)`, `frame(ctx, seconds, share)` and `leave(ctx)`; a step
turns it on with `"x-effects": { "name": { ...params } }`. `ctx.reducedMotion` is the player's `reducedMotion` at each
call: its own setting, or `prefers-reduced-motion` with `'auto'`. Returns a function that stops them.

## Accessibility

- The story is also an ordered list of text (`renderStoryText`); the current step has `aria-current="step"`.
- `StoryControl` is a labeled group of labeled buttons. With focus inside it (or inside `keyboardTarget`), Left and Right arrows move between steps and Space plays or pauses. A polite live region announces "Step 2 of 4: Berlin".
- Nothing plays until `play()` is called, and `pause()` stops all motion at once (WCAG 2.2.2).
- `reducedMotion: 'auto'` follows `prefers-reduced-motion`: steps cut instead of flying. `true` or `false` overrides it.
- Labels can be translated through `labels`.

## Limits

- The camera is the MapLibre camera (center, zoom, bearing, pitch); terrain elevation and roll are not part of v1.
- Layer state covers visibility, opacity and filter only; other paint properties are out of scope by design.
- No video encoder: `frameTimes` and `cameraAt` give the frames, the capture and encoding are up to you.
- In `scroll` mode the steps are driven by `IntersectionObserver`; without it the player warns and stays on its step.

## Demo

```sh
npm install
npm run demo
```

Open the printed address; `?mode=scroll` switches to the scroll story.

## Browser support

The browsers MapLibre GL JS 5 and 6 support: recent Chrome, Edge, Firefox and Safari, desktop and mobile, with WebGL 2 and ES2022 modules. The page uses `IntersectionObserver`, `matchMedia` (for reduced motion) and `Intl.NumberFormat`, all in those browsers. The player's pure parts (the timeline, the cameras, the checks of a story) run in Node 20 or newer too.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the setup, the checks a change must pass and the sign-off. Please follow the [code of conduct](CODE_OF_CONDUCT.md), and report security issues privately as in [SECURITY.md](SECURITY.md).

## License

MIT, see [LICENSE](LICENSE). Algorithms: [THIRD_PARTY.md](THIRD_PARTY.md). The optional scene engine is a separate package under Apache-2.0.
