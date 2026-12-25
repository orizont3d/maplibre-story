// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// mountStory without WebGL: a stand in MapLibre module whose Map is the fake map of the other tests.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STYLE, mountStory } from '../src/index.js';
import { fakeMap, tinyStory } from './helpers.js';

function stubMotion() {
  const mq = { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
  const matchMedia = vi.fn(() => mq);
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true, writable: true });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
}
function maplibre(loadedAtOnce: boolean) {
  const made: Record<string, unknown>[] = [];
  let onLoad: (() => void) | undefined;
  class Map {
    constructor(options: Record<string, unknown>) {
      made.push(options);
      Object.assign(this, fakeMap(), { on: () => this, once: (t: string, f: () => void) => { if (t === 'load') onLoad = f; return this; }, loaded: () => loadedAtOnce });
    }
  }
  return { module: { Map } as never, made, load: () => onLoad?.() };
}
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('mountStory', () => {
  it('makes the map in a .map-stage at the first camera, waits for its style, and lays out one card per step', async () => {
    stubMotion();
    const ml = maplibre(false);
    const pending = mountStory(document.body, tinyStory(), { maplibregl: ml.module, video: false });
    await Promise.resolve();
    expect(ml.made).toHaveLength(1);
    expect(ml.made[0]).toMatchObject({ style: DEFAULT_STYLE, center: [0, 0], zoom: 2, bearing: 0, pitch: 0 });
    expect((ml.made[0]!.container as HTMLElement).className).toBe('map-stage');
    ml.load();
    const { story, player, page } = await pending;
    expect(story.steps).toHaveLength(3);
    expect(page.cards).toHaveLength(3);
    expect(player.playing).toBe(false);
    page.destroy(); player.destroy();
  });
  it('the story\'s x-style wins over the default; options.style over both; autoplay plays', async () => {
    stubMotion();
    const ml = maplibre(true);
    const styled = { ...tinyStory(), 'x-style': 'https://example.org/story-style.json' };
    const a = await mountStory(document.body, styled, { maplibregl: ml.module, video: false });
    expect(ml.made[0]!.style).toBe('https://example.org/story-style.json');
    const b = await mountStory(document.body, styled, { maplibregl: ml.module, video: false, style: 'https://example.org/given.json', autoplay: true });
    expect(ml.made[1]!.style).toBe('https://example.org/given.json');
    expect(b.player.playing).toBe(true);
    for (const m of [a, b]) { m.page.destroy(); m.player.destroy(); }
  });
  it('refuses a story that does not check, and a page with no MapLibre, in words', async () => {
    stubMotion();
    await expect(mountStory(document.body, { version: 1, steps: [] }, { maplibregl: maplibre(true).module })).rejects.toThrow();
    await expect(mountStory(document.body, tinyStory())).rejects.toThrow(/MapLibre GL JS is needed/);
  });
  it('a story URL that does not answer is an error with its status', async () => {
    stubMotion();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })));
    await expect(mountStory(document.body, 'missing.story.json', { maplibregl: maplibre(true).module })).rejects.toThrow(/could not be read \(404\)/);
  });
});
