# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-25

First public release.

### Added

- Story format v1: TypeScript types and a JSON Schema (2020-12), `https://orizont3d.com/schemas/story/v1.json`.
- `validateStory` / `parseStory`: every problem reported with the field path and a sentence.
- Pure timeline: `stepAt`, `totalSeconds`, `cameraAt`, `flightSeconds`, `frameTimes`, `layerStateAt`. Flights after van Wijk and Nuij (2003), across the antimeridian when shorter, the shortest turn for bearing; reduced motion cuts.
- `StoryPlayer` on any MapLibre map: timed, manual and scroll modes, typed events, layer visibility, opacity and filter per step.
- `renderStoryText` (the ordered text alternative) and `StoryControl` (keyboard, labeled buttons, live region).
- Demo with a synthetic four step story on the MapLibre demo tiles.
- Step motions (`x-motion`: fade, outline, reveal, count) played by the player on every frame, and `x-fit` boxes with `fitStory`; the motion helpers are exported.
- `mountStory(container, story)` and the ready page `viewer.html?src=story.json`: a story file on screen in one call, with the map, the page and the controls; an error shown in words, not a blank page.
- The optional scene engine (relief, light by the hour, trees, night, charts, the ending, transitions) is its own package, `@orizont3d/maplibre-story-scene` (Apache-2.0); `mountScene` takes a built-in story or one given at run time.
- `@orizont3d/maplibre-story/record`: the clip checks, text zones, text panel and formats, as a separate entry.
- The step list takes its texts in another language (`labels`); each "Show on map" button's accessible name starts with its visible text; the control's step counter keeps its contrast in dark pages.
- `layout/`: the story page layout (the card column, Story and Video, the progress dots, "Layers and legend"), the same files every host plays its stories in: `openStoryPage`, `pageSteps`, the card texts (`layout/story-page.js`), the legend box (`layout/legend.js`), the shared settings (`layout/story-settings.js`: the steps the Video plays, the panels it showed) and its look (`layout/story.css`), with their types.

[0.1.0]: https://github.com/orizont3d/maplibre-story/releases/tag/v0.1.0
