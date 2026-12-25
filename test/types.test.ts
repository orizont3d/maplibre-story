// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import type { IControl, Map } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import type { StoryControl, StoryMap } from '../src/index.js';

// Compile time checks (tsc --noEmit): a real MapLibre map is a StoryMap, and StoryControl is an IControl.
export const mapFits = (m: Map): StoryMap => m;
export const controlFits = (c: StoryControl): IControl => c;

describe('types', () => {
  it('compile against maplibre-gl', () => {
    expect(typeof mapFits).toBe('function');
    expect(typeof controlFits).toBe('function');
  });
});
