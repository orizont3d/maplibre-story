// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { countAt, outlineGradient, progress, revealOpacity, settle, tween } from '../src/index.js';

describe('motion', () => {
  it('progress is 0 before, 1 after, linear between', () => {
    expect(progress(0, 1, 3)).toBe(0);
    expect(progress(2, 1, 3)).toBe(0.5);
    expect(progress(9, 1, 3)).toBe(1);
    expect(progress(1, 1, 1)).toBe(1);
  });
  it('settle never passes its target (no overshoot)', () => {
    for (let p = 0; p <= 1.0001; p += 0.01) { expect(settle(p)).toBeLessThanOrEqual(1); expect(settle(p)).toBeGreaterThanOrEqual(0); }
    expect(settle(1)).toBe(1);
    expect(settle(0.5)).toBeGreaterThan(0.5);
  });
  it('a count settles on its exact target and is monotonic', () => {
    let last = 437;
    for (let p = 0; p <= 1; p += 0.05) { const n = countAt(437, 1257, p); expect(n).toBeGreaterThanOrEqual(last); last = n; }
    expect(countAt(437, 1257, 1)).toBe(1257);
    expect(countAt(437, 1257, 0)).toBe(437);
  });
  it('the outline shows nothing at 0 and the whole line at 1', () => {
    expect(outlineGradient(0, '#fff')[4]).toBe('rgba(0,0,0,0)');
    expect(outlineGradient(1, '#fff')).toEqual(['step', ['line-progress'], '#fff', 1, '#fff']);
  });
  it('the reveal front starts at 0 and passes the farthest feature', () => {
    const e = revealOpacity(1, 100, 'd', 10) as unknown[];
    expect(JSON.stringify(e)).toContain('"d"');
    expect(((e[2] as unknown[])[2] as unknown[])[1]).toEqual(['-', 110, ['to-number', ['get', 'd'], 0]]);
  });
  it('tween settles from one value to another', () => { expect(tween(0, 1, 0)).toBe(0); expect(tween(0, 1, 1)).toBe(1); });
});

import { StoryPlayer, fitStory, type Story } from '../src/index.js';
import { fakeMap } from './helpers.js';

describe('the player runs the motions', () => {
  const story = (): Story => ({
    version: 1,
    steps: [
      { camera: { center: [0, 0], zoom: 2 }, duration: 4, layers: { water: { opacity: 0 } } },
      { camera: { center: [0, 0], zoom: 2 }, duration: 4, flight: 0, layers: { water: { opacity: 0 } },
        'x-motion': [{ type: 'fade', layer: 'water', property: 'fill-opacity', from: 0, to: 1, start: 1, end: 3 },
                     { type: 'outline', layer: 'roads', color: '#f00', start: 0, end: 2 }] },
      { camera: { center: [0, 0], zoom: 2 }, duration: 4, flight: 0, layers: { water: { opacity: 1 } } },
    ],
  } as unknown as Story);
  it('seeking inside a step puts each motion where it is at that time', () => {
    const map = fakeMap();
    map.layers.roads!.paint['line-gradient'] = 'original';
    const p = new StoryPlayer(map as never, story(), { reducedMotion: false });
    p.seek(4 + 1);
    expect(JSON.stringify(map.layers.roads!.paint['line-gradient'])).toContain('rgba(0,0,0,0)'); // half drawn
    p.seek(4 + 2);
    expect(map.layers.water!.paint['fill-opacity']).toBeCloseTo(1 - Math.pow(0.5, 3));
    p.seek(9);
    expect(map.layers.water!.paint['fill-opacity']).toBe(1);
    expect(map.layers.roads!.paint['line-gradient']).toBe('original'); // back as the style had it
    p.destroy();
  });
  it('under reduced motion a step shows its motions finished', () => {
    const map = fakeMap();
    const p = new StoryPlayer(map as never, story(), { reducedMotion: true });
    p.goTo(1);
    expect(map.layers.water!.paint['fill-opacity']).toBe(1);
    p.destroy();
  });
  it('fitStory turns an x-fit box into a camera for the map size', () => {
    const s = story();
    (s.steps[0] as unknown as Record<string, unknown>)['x-fit'] = [[0, 0], [10, 10]];
    const m = { cameraForBounds: () => ({ center: { lng: 5, lat: 5 }, zoom: 6 }) };
    expect(fitStory(m, s).steps[0]!.camera).toEqual({ center: [5, 5], zoom: 6 });
    expect(fitStory({}, s)).toBe(s);
  });
});
