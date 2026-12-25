// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameraAt, stepCamera, stepStart, StoryPlayer, totalSeconds } from '../src/index.js';
import { fakeMap, tinyStory } from './helpers.js';

const viewport = { width: 800, height: 600 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StoryPlayer', () => {
  it('starts on the first step: camera and layers, nothing playing', () => {
    const map = fakeMap();
    const p = new StoryPlayer(map, tinyStory(), { reducedMotion: false });
    expect(map.jumps[0]).toEqual(stepCamera(tinyStory().steps[0]!));
    expect(map.layers.roads!.layout.visibility).toBe('none');
    expect(p.index).toBe(0);
    expect(p.playing).toBe(false);
    p.destroy();
  });

  it('plays the whole story in timed mode with the timeline camera, then ends', () => {
    const map = fakeMap();
    const story = tinyStory();
    const p = new StoryPlayer(map, story, { reducedMotion: false });
    const steps: number[] = [];
    const end = vi.fn();
    p.on('step', (e) => steps.push(e.index));
    p.on('end', end);
    p.play();
    expect(p.playing).toBe(true);
    vi.advanceTimersByTime(13_000);
    expect(steps).toEqual([1, 2]);
    expect(end).toHaveBeenCalledOnce();
    expect(p.playing).toBe(false);
    expect(p.time).toBe(totalSeconds(story));
    // Every frame drawn is exactly the timeline's camera at the player's time.
    const last = map.jumps.at(-1)!;
    expect(last).toEqual(cameraAt(story, p.time, { viewport }));
    p.destroy();
  });

  it('applies layer state per step without recreating anything', () => {
    const map = fakeMap();
    const p = new StoryPlayer(map, tinyStory(), { reducedMotion: false });
    p.seek(5);
    expect(map.layers.water!.paint['fill-opacity']).toBe(0.5);
    p.seek(9);
    expect(map.layers.roads!.layout.visibility).toBe('visible');
    expect(map.layers.water!.filter).toEqual(['==', 'kind', 'lake']);
    // Back to the start: layers return to the first step's state and the style's own values.
    p.seek(0);
    expect(map.layers.roads!.layout.visibility).toBe('none');
    expect(map.layers.water!.paint['fill-opacity']).toBeUndefined();
    expect(map.layers.water!.filter).toBeUndefined();
    p.destroy();
    expect(map.layers.roads!.layout.visibility).toBeUndefined();
  });

  it('warns once about a missing layer and goes on', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const map = fakeMap({ roads: 'line' });
    const p = new StoryPlayer(map, tinyStory(), { reducedMotion: false });
    p.seek(5);
    p.seek(9);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('layer "water" is not in the map style');
    expect(p.index).toBe(2);
    p.destroy();
  });

  it('sets the opacity property that fits the layer type', () => {
    const map = fakeMap({ roads: 'symbol', water: 'circle' });
    const p = new StoryPlayer(map, tinyStory(), { reducedMotion: false });
    p.seek(5);
    expect(map.layers.water!.paint).toEqual({ 'circle-opacity': 0.5, 'circle-stroke-opacity': 0.5 });
    p.destroy();
  });

  it('pauses at once (WCAG 2.2.2) and resumes from the same time', () => {
    const map = fakeMap();
    const p = new StoryPlayer(map, tinyStory(), { reducedMotion: false });
    p.play();
    vi.advanceTimersByTime(1000);
    p.pause();
    const t = p.time, n = map.jumps.length;
    vi.advanceTimersByTime(2000);
    expect(p.time).toBe(t);
    expect(map.jumps.length).toBe(n);
    p.toggle();
    expect(p.playing).toBe(true);
    p.destroy();
  });

  it('in manual mode, next() flies the story flight and holds on the step', () => {
    const map = fakeMap();
    const story = tinyStory();
    const p = new StoryPlayer(map, story, { mode: 'manual', reducedMotion: false });
    p.next();
    expect(p.index).toBe(1);
    vi.advanceTimersByTime(5000);
    expect(p.playing).toBe(false);
    expect(p.time).toBeCloseTo(stepStart(story, 1) + 2, 9);
    expect(map.jumps.at(-1)).toEqual(stepCamera(story.steps[1]!));
    p.prev();
    vi.advanceTimersByTime(5000);
    expect(p.index).toBe(0);
    expect(map.jumps.at(-1)).toEqual(stepCamera(story.steps[0]!));
    p.destroy();
  });

  it('goTo a far step flies straight there and lands exactly', () => {
    const map = fakeMap();
    const story = tinyStory();
    const p = new StoryPlayer(map, story, { mode: 'manual', reducedMotion: false });
    p.goTo(2);
    expect(p.index).toBe(2);
    vi.advanceTimersByTime(10);
    vi.advanceTimersByTime(5000);
    expect(map.jumps.at(-1)).toEqual(stepCamera(story.steps[2]!));
    p.goTo(99);
    expect(p.index).toBe(2);
    p.destroy();
  });

  it('cuts under reduced motion: one jump straight to the step camera', () => {
    const map = fakeMap();
    const story = tinyStory();
    const p = new StoryPlayer(map, story, { mode: 'manual', reducedMotion: true });
    const before = map.jumps.length;
    p.next();
    expect(map.jumps.length).toBe(before + 1);
    expect(map.jumps.at(-1)).toEqual(stepCamera(story.steps[1]!));
    p.destroy();
  });

  it("follows prefers-reduced-motion with 'auto'", () => {
    const listeners: Array<() => void> = [];
    const mq = { matches: true, addEventListener: (_: string, l: () => void) => listeners.push(l), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', vi.fn(() => mq));
    const p = new StoryPlayer(fakeMap(), tinyStory());
    expect(p.reducedMotion).toBe(true);
    mq.matches = false;
    expect(p.reducedMotion).toBe(false);
    p.destroy();
    expect(mq.removeEventListener).toHaveBeenCalled();
  });

  it('emits progress with time and total', () => {
    const p = new StoryPlayer(fakeMap(), tinyStory(), { reducedMotion: false });
    const progress = vi.fn();
    p.on('progress', progress);
    p.seek(6);
    expect(progress).toHaveBeenLastCalledWith({ time: 6, total: 12, index: 1 });
    p.destroy();
  });

  it('in scroll mode, the element crossing the middle becomes the current step', () => {
    let callback: IntersectionObserverCallback | null = null;
    const observed: Element[] = [];
    const disconnect = vi.fn();
    class FakeIO {
      constructor(cb: IntersectionObserverCallback, public options: IntersectionObserverInit) { callback = cb; }
      observe(el: Element) { observed.push(el); }
      disconnect = disconnect;
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);
    const els = [0, 1, 2].map(() => document.createElement('section'));
    const p = new StoryPlayer(fakeMap(), tinyStory(), { mode: 'scroll', reducedMotion: true, scrollElements: els });
    expect(observed).toEqual(els);
    callback!([{ target: els[2]!, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
    expect(p.index).toBe(2);
    p.destroy();
    expect(disconnect).toHaveBeenCalled();
  });

  it('refuses an empty story', () => {
    expect(() => new StoryPlayer(fakeMap(), { version: 1, steps: [] })).toThrow(/at least one step/);
  });
});
