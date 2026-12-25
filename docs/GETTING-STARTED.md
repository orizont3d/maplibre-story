# Your first map story in ten minutes

This guide takes you from nothing to a story on the web: a map that moves from place to place, with a text for each
step, Play, keyboard controls, a Video mode and a text version for screen readers. You need a text editor and a way to
serve a folder over HTTP (for example `python3 -m http.server`).

## 1. Get the files

Either install the package:

```sh
npm install @orizont3d/maplibre-story maplibre-gl
```

and copy `node_modules/@orizont3d/maplibre-story/viewer.html`, `page.css` and the `dist/` folder into a folder of your
site, or download the package from npm and take the same three items. They are all you need.

## 2. Write `story.json`

Put this next to `viewer.html`:

```json
{
  "version": 1,
  "title": { "en": "Three bridges", "fr": "Trois ponts" },
  "lang": ["en", "fr"],
  "steps": [
    {
      "title": "Where the river bends",
      "text": "Every story starts with a camera: a center, a zoom, and if you like a bearing and a pitch.",
      "camera": { "center": [2.35, 48.86], "zoom": 5 },
      "duration": 6
    },
    {
      "title": "Closer",
      "text": "The camera flies from one step to the next. The flight is part of the step's duration.",
      "camera": { "center": [2.33, 48.86], "zoom": 13, "bearing": 30, "pitch": 50 },
      "duration": 8,
      "flight": 4
    },
    {
      "title": "Only what matters",
      "text": "A step can show, hide, fade or filter the layers of your map style.",
      "camera": { "center": [2.35, 48.855], "zoom": 14 },
      "duration": 7,
      "layers": { "poi-label": { "visible": false } }
    }
  ]
}
```

What each field means:

- `version`: always `1`.
- `title`, `text`: a plain string, or one string per language (`{ "en": "...", "fr": "..." }`). `lang` says which
  language to prefer when the page does not ask for one.
- `camera`: `center` is `[longitude, latitude]`; `zoom` 0 to 24; `bearing` in degrees; `pitch` 0 to 85.
- `duration`: how long the step lasts in seconds, the flight included. `flight`: the seconds of flight at its start (left
  out, it is chosen from the distance).
- `layers`: the id of a layer in your map style, then `visible`, `opacity` (0 to 1) or `filter` (a MapLibre filter
  expression). The state holds from that step on; going back restores the style's own values.

The full format is in the [README](../README.md#the-story-format-v1) and in the JSON Schema
`schema/story.v1.json`: point your editor at it and it checks the story while you type.

## 3. Open it

Serve the folder and open:

```
http://localhost:8000/viewer.html?src=story.json
```

Add `&lang=fr` for another language. The page shows the map, the story's text in a panel, the steps as dots, Play,
Previous and Next, and a Video button that plays the story full screen with the text on the frame.

## 4. Use your own map

By default the map is MapLibre's demo tiles. To use your own style, add `"x-style"` to the story:

```json
{ "version": 1, "x-style": "https://example.com/my-style.json", "steps": [ ... ] }
```

The layer ids in `layers` are the ids of that style.

## 5. Put it in your own page

Instead of `viewer.html`, one call in any page that loads MapLibre GL JS:

```html
<link rel="stylesheet" href="maplibre-gl.css">
<link rel="stylesheet" href="page.css">
<script src="maplibre-gl.js"></script>
<main id="story" style="height: 100vh"></main>
<script type="module">
  import { mountStory } from "./dist/index.js";
  await mountStory(document.getElementById("story"), "story.json", { lang: "en", layout: "panel" });
</script>
```

With a bundler, import MapLibre and pass it: `mountStory(el, "story.json", { maplibregl })`.

Useful options:

| Option | What it does |
| --- | --- |
| `layout` | `panel` (a column on the left, the default), `overlay` (cards over the map), `split` (text beside the map), `caption` (one card at the bottom). Under 600 px every layout becomes a sheet at the bottom. |
| `lang` | The language to show. |
| `autoplay` | Starts playing at once. |
| `video` | `false` hides the Video button. |
| `remember` | `false` stops keeping the step in the address (`#step-3`). |
| `labels`, `videoLabels` | The interface texts in another language. |
| `style` | A map style that wins over the story's `x-style`. |

`mountStory` returns `{ story, map, player, page }`: the parsed story, the MapLibre map, the player (`play()`,
`pause()`, `next()`, `prev()`, `goTo(i)`, `seek(t)`, events) and the page.

## 6. Publish

The folder is static: GitHub Pages, Netlify, any web server. Keep `story.json` next to the page, or give `src` a full
address (the server must then allow cross-origin requests).

## When something is wrong

The story is checked before anything is drawn. `viewer.html` then shows a short message instead of a blank page, and
the console (or `validateStory(story)` in your code) gives every problem with its place in the file, for example:

| Message | What to do |
| --- | --- |
| `steps[2].camera.zoom must be a number between 0 and 24` | Fix the number in the third step (counting from 0). |
| `steps[1].flight must not be longer than the step duration (2 s)` | Make `flight` shorter than `duration`. |
| `steps[0].foo is not a known field (extensions must start with "x-")` | Remove it, or name it `x-foo` if it is your own extension. |
| `the story could not be read (404)` | The `src` address is wrong, or the file is not served. |

A layer id that is not in the map style is skipped with a warning in the console (`layer "..." is not in the map style`); the story goes on.

## Going further

- **Motions inside a step** (fade a layer in, draw an outline, count a number up): `x-motion`, in the README.
- **Effects of your own** on the player's clock: `attachEffects(player, story, { myEffect })` with `enter`, `frame`
  and `leave`; a step turns them on with `"x-effects": { "myEffect": { ... } }`.
- **Clips**: `@orizont3d/maplibre-story/record` checks a story for video and lays out the text on the frame.
- **The scene engine** (relief, light by the hour, night, trees, charts, transitions): `@orizont3d/maplibre-story/scene`,
  optional; see the README.
- **Examples**: thirty stories of one city, each a different technique, in the examples repository.
