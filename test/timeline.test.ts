// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
  cameraAt,
  flightPath,
  flightSeconds,
  frameTimes,
  layerStateAt,
  stepAt,
  stepCamera,
  stepStart,
  storyLayerIds,
  totalSeconds,
  type CameraOptions,
  type Story,
} from '../src/index.js';
import { loadExample, tinyStory } from './helpers.js';

const close = (a: CameraOptions, b: CameraOptions, digits = 6) => {
  expect(a.center[0]).toBeCloseTo(b.center[0], digits);
  expect(a.center[1]).toBeCloseTo(b.center[1], digits);
  expect(a.zoom).toBeCloseTo(b.zoom, digits);
  expect(a.bearing).toBeCloseTo(b.bearing, digits);
  expect(a.pitch).toBeCloseTo(b.pitch, digits);
};

describe('stepAt and totalSeconds', () => {
  const s = tinyStory();
  it('sums durations and finds the step at t', () => {
    expect(totalSeconds(s)).toBe(12);
    expect(stepAt(s, 0)).toEqual({ index: 0, start: 0, duration: 4 });
    expect(stepAt(s, 3.999).index).toBe(0);
    expect(stepAt(s, 4)).toEqual({ index: 1, start: 4, duration: 4 });
    expect(stepAt(s, 12).index).toBe(2);
    expect(stepAt(s, 99).index).toBe(2);
    expect(stepStart(s, 2)).toBe(8);
  });
});

describe('cameraAt', () => {
  const s = loadExample();
  const total = totalSeconds(s);

  it('is deterministic: the same t gives the same camera', () => {
    for (let t = 0; t <= total; t += 0.37) {
      expect(cameraAt(s, t)).toEqual(cameraAt(s, t));
      expect(cameraAt(s, t, { viewport: { width: 640, height: 360 } })).toEqual(cameraAt(s, t, { viewport: { width: 640, height: 360 } }));
    }
  });

  it('holds the first step camera through the first step', () => {
    expect(cameraAt(s, 0)).toEqual(stepCamera(s.steps[0]!));
    expect(cameraAt(s, 5.9)).toEqual(stepCamera(s.steps[0]!));
  });

  it('is continuous at every step boundary', () => {
    for (let i = 1; i < s.steps.length; i++) {
      const t = stepStart(s, i);
      close(cameraAt(s, t - 1e-7), cameraAt(s, t), 4);
      close(cameraAt(s, t), stepCamera(s.steps[i - 1]!));
    }
  });

  it('starts and ends each flight exactly on the step cameras', () => {
    for (let i = 1; i < s.steps.length; i++) {
      const start = stepStart(s, i), fly = flightSeconds(s, i);
      expect(cameraAt(s, start)).toEqual(stepCamera(s.steps[i - 1]!));
      expect(cameraAt(s, start + fly)).toEqual(stepCamera(s.steps[i]!));
      close(cameraAt(s, start + fly - 1e-6), stepCamera(s.steps[i]!), 3);
    }
  });

  it('moves without jumps inside a flight', () => {
    const start = stepStart(s, 1), fly = flightSeconds(s, 1);
    let prev = cameraAt(s, start);
    for (let k = 1; k <= 200; k++) {
      const c = cameraAt(s, start + (fly * k) / 200);
      expect(Math.abs(c.center[0] - prev.center[0])).toBeLessThan(0.5);
      expect(Math.abs(c.zoom - prev.zoom)).toBeLessThan(0.1);
      prev = c;
    }
  });

  it('clamps t outside the story', () => {
    expect(cameraAt(s, -5)).toEqual(cameraAt(s, 0));
    expect(cameraAt(s, total + 10)).toEqual(stepCamera(s.steps[3]!));
    expect(cameraAt(s, Number.NaN)).toEqual(cameraAt(s, 0));
  });

  it('cuts between steps under reduced motion', () => {
    for (let i = 0; i < s.steps.length; i++) {
      const start = stepStart(s, i);
      expect(cameraAt(s, start, { reducedMotion: true })).toEqual(stepCamera(s.steps[i]!));
      expect(cameraAt(s, start + 0.5, { reducedMotion: true })).toEqual(stepCamera(s.steps[i]!));
    }
    expect(flightSeconds(s, 2, { reducedMotion: true })).toBe(0);
  });
});

describe('flightSeconds', () => {
  const s = loadExample();
  it('is 0 on the first step, the given flight when set, and at most half the duration when automatic', () => {
    expect(flightSeconds(s, 0)).toBe(0);
    expect(flightSeconds(s, 2)).toBe(3);
    for (const i of [1, 3]) {
      expect(flightSeconds(s, i)).toBeGreaterThan(0);
      expect(flightSeconds(s, i)).toBeLessThanOrEqual(s.steps[i]!.duration / 2);
    }
  });
  it('treats flight 0 as a cut', () => {
    const t = tinyStory();
    t.steps[1]!.flight = 0;
    expect(cameraAt(t, 4)).toEqual(stepCamera(t.steps[1]!));
  });
});

describe('flightPath (van Wijk and Nuij)', () => {
  const cam = (lng: number, lat: number, zoom: number, bearing = 0, pitch = 0): CameraOptions => ({ center: [lng, lat], zoom, bearing, pitch });

  it('zooms out mid way on a long flight and back in at the end', () => {
    const p = flightPath(cam(2.35, 48.85, 10), cam(-74, 40.7, 10));
    expect(p.at(0.5).zoom).toBeLessThan(6);
    expect(p.at(1)).toEqual(cam(-74, 40.7, 10));
    expect(p.at(0)).toEqual(cam(2.35, 48.85, 10));
  });

  it('is a pure zoom when the center does not move', () => {
    const p = flightPath(cam(5, 5, 3), cam(5, 5, 7));
    expect(p.length).toBeCloseTo(Math.log(16) / 1.42, 6);
    const mid = p.at(0.5);
    expect(mid.center[0]).toBeCloseTo(5, 9);
    expect(mid.zoom).toBeCloseTo(5, 6);
  });

  it('crosses the antimeridian when that is shorter', () => {
    const p = flightPath(cam(170, 0, 4), cam(-170, 0, 4));
    for (let k = 1; k < 20; k++) {
      const lng = p.at(k / 20).center[0];
      expect(Math.abs(lng)).toBeGreaterThan(165);
    }
    expect(p.at(0.5).center[0]).toBeCloseTo(180, 0);
  });

  it('turns the shortest way', () => {
    const p = flightPath(cam(0, 0, 4, 350), cam(0, 0, 4, 10));
    expect(p.at(0.5).bearing).toBeCloseTo(0, 6);
    const q = flightPath(cam(0, 0, 4, -170), cam(0, 0, 4, 170));
    expect(Math.abs(q.at(0.5).bearing)).toBeCloseTo(180, 6);
  });

  it('travels at an even pace along the path (equal steps of the path parameter)', () => {
    const p = flightPath(cam(0, 0, 4), cam(40, 0, 4));
    expect(p.length).toBeGreaterThan(0);
    // Symmetric endpoints give a symmetric path: the middle is halfway in longitude.
    expect(p.at(0.5).center[0]).toBeCloseTo(20, 6);
  });
});

describe('frameTimes', () => {
  it('lists the frame times at fps', () => {
    const s = tinyStory();
    const f = frameTimes(s, 30);
    expect(f).toHaveLength(360);
    expect(f[0]).toBe(0);
    expect(f[359]).toBeCloseTo(359 / 30, 12);
    const odd: Story = { version: 1, steps: [{ camera: { center: [0, 0], zoom: 1 }, duration: 1.01 }] };
    expect(frameTimes(odd, 10)).toHaveLength(11);
    expect(() => frameTimes(s, 0)).toThrow(RangeError);
  });
});

describe('layer state', () => {
  it('accumulates step by step, later fields winning', () => {
    const s = tinyStory();
    expect(storyLayerIds(s)).toEqual(['roads', 'water']);
    expect(layerStateAt(s, 0)).toEqual({ roads: { visible: false } });
    expect(layerStateAt(s, 1)).toEqual({ roads: { visible: false }, water: { opacity: 0.5 } });
    expect(layerStateAt(s, 2)).toEqual({ roads: { visible: true }, water: { opacity: 0.5, filter: ['==', 'kind', 'lake'] } });
  });
});
