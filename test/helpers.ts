// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import type { Story } from '../src/index.js';
import type { StoryMap } from '../src/map.js';

export const loadExample = (): Story =>
  JSON.parse(readFileSync(join(import.meta.dirname, '..', 'examples', 'capitals.story.json'), 'utf8')) as Story;

/** A synthetic three step story; layer ids are made up. */
export const tinyStory = (): Story => ({
  version: 1,
  title: 'Tiny',
  steps: [
    { camera: { center: [0, 0], zoom: 2 }, duration: 4, title: 'One', layers: { roads: { visible: false } } },
    { camera: { center: [10, 10], zoom: 4, bearing: 90 }, duration: 4, flight: 2, title: 'Two', text: 'Second step.', layers: { water: { opacity: 0.5 } } },
    { camera: { center: [20, 0], zoom: 3, pitch: 40 }, duration: 4, flight: 2, title: { en: 'Three', fr: 'Trois' }, layers: { roads: { visible: true }, water: { filter: ['==', 'kind', 'lake'] } } },
  ],
});

interface FakeLayer { type: string; layout: Record<string, unknown>; paint: Record<string, unknown>; filter: unknown }

/** A stand in for maplibregl.Map with only what the player touches. */
export function fakeMap(layers: Record<string, string> = { roads: 'line', water: 'fill' }) {
  const state: Record<string, FakeLayer> = {};
  for (const [id, type] of Object.entries(layers)) state[id] = { type, layout: {}, paint: {}, filter: undefined };
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 800 });
  Object.defineProperty(container, 'clientHeight', { value: 600 });
  const map = {
    layers: state,
    jumps: [] as Array<{ center: [number, number]; zoom: number; bearing: number; pitch: number }>,
    jumpTo: vi.fn(function (this: void, c: { center: [number, number]; zoom: number; bearing: number; pitch: number }) { map.jumps.push(c); }),
    getLayer: (id: string) => (state[id] ? { type: state[id]!.type } : undefined),
    getLayoutProperty: (id: string, k: string) => state[id]?.layout[k],
    setLayoutProperty: vi.fn((id: string, k: string, v: unknown) => { state[id]!.layout[k] = v; }),
    getPaintProperty: (id: string, k: string) => state[id]?.paint[k],
    setPaintProperty: vi.fn((id: string, k: string, v: unknown) => { state[id]!.paint[k] = v; }),
    getFilter: (id: string) => state[id]?.filter,
    setFilter: vi.fn((id: string, f?: unknown) => { state[id]!.filter = f ?? undefined; }),
    getContainer: () => container,
  };
  const typed: StoryMap = map;
  void typed;
  return map;
}
