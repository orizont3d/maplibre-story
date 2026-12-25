// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import type { Story } from '../src/index.js';
import { fitPadding, frameText } from '../src/record/overlay.js';

const cam = { center: [10, 50] as [number, number], zoom: 4 };
const story = {
  version: 1,
  steps: [
    { camera: cam, duration: 4, 'x-overlay': [{ kind: 'headline', text: { en: '12 <b> places', ro: '12 locuri' } }] },
    { camera: cam, duration: 4, 'x-overlay': [{ kind: 'headline', text: 'At 20: {n}' }],
      'x-motion': [{ type: 'count', zone: 0, from: 1000, to: 2000, start: 1, end: 3 }] },
    { camera: cam, duration: 2, 'x-end': true, 'x-overlay': [{ text: 'End' }] },
  ],
} as unknown as Story;

describe('frameText', () => {
  it('writes the zones of the current step, escaped, in the chosen language', () => {
    expect(frameText(story, 1, 'en').html).toBe('<div class="msr-zone msr-headline">12 &lt;b&gt; places</div>');
    expect(frameText(story, 1, 'ro').html).toContain('12 locuri');
  });
  it('writes a count where it is, formatted, and settles on its target', () => {
    expect(frameText(story, 4.5, 'en').html).toContain('At 20: 1,000');
    expect(frameText(story, 7.9, 'en').html).toContain('At 20: 2,000');
    expect(frameText(story, 7.9, 'ro').html).toContain('2.000');
  });
  it('marks the end card', () => { expect(frameText(story, 9, 'en').end).toBe(true); expect(frameText(story, 1, 'en').end).toBe(false); });
  it('keeps the map beside the panel in landscape and above it in portrait', () => {
    expect(fitPadding(960, 540)[0]).toBe(326);
    expect(fitPadding(540, 960)[3]).toBe(288);
  });
});
