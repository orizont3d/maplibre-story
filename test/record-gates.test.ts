// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import type { Story } from '../src/index.js';
import { checkClip } from '../src/record/gates.js';

const cam = { center: [10, 50] as [number, number], zoom: 4 };
const good = (): Story => ({
  version: 1,
  'x-approved': '2026-12-17',
  steps: [
    { camera: cam, duration: 4, 'x-overlay': [{ kind: 'headline', text: '12 of 40 places' }, { text: 'are small' }] },
    { camera: cam, duration: 5, 'x-overlay': [{ kind: 'headline', text: 'At 20: {n}' }] },
    { camera: cam, duration: 4, 'x-end': true, 'x-overlay': [{ kind: 'headline', text: 'Open data' }, { kind: 'source', text: 'example.org' }] },
  ],
} as unknown as Story);

describe('checkClip', () => {
  it('passes a short, readable story with a cover text and an end card', () => {
    const r = checkClip(good());
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.seconds).toBe(13);
  });
  it('refuses a clip over 30 s', () => {
    const s = good(); s.steps[1]!.duration = 25;
    expect(checkClip(s).problems.map((p) => p.message).join()).toMatch(/more than 30 s/);
  });
  it('refuses more than 3 text zones and text too fast to read', () => {
    const s = good();
    (s.steps[1] as unknown as Record<string, unknown>)['x-overlay'] = [1, 2, 3, 4].map((i) => ({ text: `zone ${i} with a long sentence to read here` }));
    const m = checkClip(s).problems.map((p) => p.message).join(' | ');
    expect(m).toMatch(/4 text zones/);
    expect(m).toMatch(/characters need/);
  });
  it('needs text on the first frame and an end card', () => {
    const s = good();
    delete (s.steps[0] as unknown as Record<string, unknown>)['x-overlay'];
    delete (s.steps[2] as unknown as Record<string, unknown>)['x-end'];
    const m = checkClip(s).problems.map((p) => p.message).join(' | ');
    expect(m).toMatch(/cover/);
    expect(m).toMatch(/end card/);
  });
  it('refuses a story nobody has played and approved', () => {
    const s = good(); delete (s as unknown as Record<string, unknown>)['x-approved'];
    expect(checkClip(s).problems.map((p) => p.message).join()).toMatch(/not been played/);
    expect(checkClip(s, { requireApproval: false }).ok).toBe(true);
  });
  it('refuses long dashes', () => {
    const s = good();
    (s.steps[0] as unknown as Record<string, unknown>)['x-overlay'] = [{ text: 'a \u2014 b' }];
    expect(checkClip(s).ok).toBe(false);
  });
});
