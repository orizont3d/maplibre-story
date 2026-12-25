// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { cubicBezier, FLIGHT_EASE, glide } from '../src/index.js';

describe('easings', () => {
  it('start at 0 and end at 1 exactly', () => {
    for (const f of [cubicBezier(0.45, 0, 0.15, 1), glide(0.25, 0.35), FLIGHT_EASE]) {
      expect(f(0)).toBe(0);
      expect(f(1)).toBe(1);
      expect(f(-1)).toBe(0);
      expect(f(2)).toBe(1);
    }
  });

  it('glide rises monotonically and is continuous where its pieces meet', () => {
    const g = glide(0.25, 0.35);
    let prev = 0;
    for (let i = 1; i <= 1000; i++) {
      const y = g(i / 1000);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
    for (const x of [0.25, 0.65]) expect(Math.abs(g(x - 1e-9) - g(x + 1e-9))).toBeLessThan(1e-6);
  });

  it('glide peaks at 1 / (1 - (a + b) / 2) of the mean speed, with zero speed at the ends', () => {
    const g = glide(0.25, 0.35), h = 1e-6;
    expect((g(0.5 + h) - g(0.5 - h)) / (2 * h)).toBeCloseTo(1 / (1 - 0.3), 5);
    expect(g(h) / h).toBeLessThan(1e-4);
    expect((1 - g(1 - h)) / h).toBeLessThan(1e-4);
  });

  it('cubicBezier matches the linear curve and the CSS ease midpoint', () => {
    const lin = cubicBezier(0, 0, 1, 1);
    for (const x of [0.1, 0.5, 0.9]) expect(lin(x)).toBeCloseTo(x, 6);
    expect(cubicBezier(0.25, 0.1, 0.25, 1)(0.5)).toBeCloseTo(0.8024, 3);
  });
});
