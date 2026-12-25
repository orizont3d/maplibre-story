// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { parseStory, renderStoryText, resolveText, StoryControl, StoryPlayer, type StoryMode } from '../src/index.js';
import example from '../examples/capitals.story.json';

const mode: StoryMode = new URLSearchParams(location.search).get('mode') === 'scroll' ? 'scroll' : 'timed';
document.getElementById(`mode-${mode}`)?.setAttribute('aria-current', 'page');

const story = parseStory(example);
const title = resolveText(story.title, 'en', story) ?? 'Story';
document.getElementById('story-title')!.textContent = `maplibre-story: ${title}`;
document.title = `${title} (maplibre-story demo)`;

const first = story.steps[0]!.camera;
const map = new MapLibreMap({
  container: 'map',
  style: 'https://demotiles.maplibre.org/style.json',
  center: first.center,
  zoom: first.zoom,
});

map.on('load', () => {
  const column = document.getElementById('story')!;
  if (mode === 'scroll') column.classList.add('scroll');
  const player = new StoryPlayer(map, story, { mode, lang: 'en', reducedMotion: 'auto' });
  const text = renderStoryText(column, story, { player, buttons: mode !== 'scroll' });
  if (mode === 'scroll') player.observe(text.items);
  else map.addControl(new StoryControl(player, { keyboardTarget: column }), 'top-right');

  const reduce = document.getElementById('reduce') as HTMLInputElement;
  reduce.checked = player.reducedMotion;
  reduce.addEventListener('change', () => { player.reducedMotion = reduce.checked ? true : 'auto'; });
});
