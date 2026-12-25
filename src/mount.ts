// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { parseStory } from './validate.js';
import { StoryPlayer } from './player.js';
import { renderStoryPage, type StoryPage, type StoryPageOptions } from './page.js';
import type { Story } from './types.js';
import type { StoryMap } from './map.js';

/** The map style used when neither the options nor the story name one (MapLibre's own demo tiles). */
export const DEFAULT_STYLE = 'https://demotiles.maplibre.org/style.json';

type MapLibre = { Map: new (options: Record<string, unknown>) => StoryMap & { on(type: string, cb: () => void): unknown; once(type: string, cb: () => void): unknown; loaded(): boolean } };

/** Options of `mountStory`: the page's options, plus the map style, the MapLibre module and autoplay. */
export interface MountOptions extends StoryPageOptions {
  /** The map style (a URL or a style object). Defaults to the story's `x-style`, then {@link DEFAULT_STYLE}. */
  style?: string | Record<string, unknown>;
  /** The MapLibre GL JS module. Defaults to the global `maplibregl`. */
  maplibregl?: MapLibre;
  /** Starts playing at once. Defaults to false. */
  autoplay?: boolean;
}

/** What `mountStory` made. */
export interface MountedStory {
  /** The story, checked with `parseStory`. */
  story: Story;
  /** The map, made in a new `.map-stage` element inside `container`; its style has loaded. */
  map: StoryMap;
  /** The player, in `timed` mode, with reduced motion following `prefers-reduced-motion`. */
  player: StoryPlayer;
  /** The page laid out in `container`. */
  page: StoryPage;
}

function maplibre(given?: MapLibre): MapLibre {
  const ml = given ?? (globalThis as { maplibregl?: MapLibre }).maplibregl;
  if (!ml) throw new Error('MapLibre GL JS is needed: load it on the page, or pass it as options.maplibregl');
  return ml;
}

/** One call from a story file to a story on screen: reads the story (a URL or an object), checks it, makes the map in
 *  `container` and lays out the page (the text, the steps, the controls, the video). */
export async function mountStory(container: HTMLElement, source: string | URL | object, options: MountOptions = {}): Promise<MountedStory> {
  const raw = typeof source === 'string' || source instanceof URL
    ? await fetch(source).then((r) => { if (!r.ok) throw new Error(`the story could not be read (${r.status})`); return r.json(); })
    : source;
  const story = parseStory(raw);
  const ml = maplibre(options.maplibregl);
  const first = story.steps[0]!.camera;
  const style = options.style ?? (raw as { 'x-style'?: string | Record<string, unknown> })['x-style'] ?? DEFAULT_STYLE;
  const stage = document.createElement('div');
  stage.className = 'map-stage';
  container.append(stage);
  const map = new ml.Map({ container: stage, style, center: first.center, zoom: first.zoom, bearing: first.bearing ?? 0, pitch: first.pitch ?? 0 });
  if (!map.loaded()) await new Promise<void>((done) => { map.once('load', () => done()); });
  const player = new StoryPlayer(map, story, { lang: options.lang, mode: 'timed', reducedMotion: 'auto' });
  const page = renderStoryPage(container, story, player, options);
  if (options.autoplay) player.play();
  return { story, map, player, page };
}
