// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachEffects, StoryPlayer, type Effect, type Story } from '../src/index.js';
import { fakeMap, tinyStory } from './helpers.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The tiny story with the effect `probe` on its first step. */
const withProbe = (): Story => {
  const story = tinyStory();
  (story.steps[0] as unknown as Record<string, unknown>)['x-effects'] = { probe: {} };
  return story;
};

/** A stand in for `prefers-reduced-motion: reduce`; `set` changes it and tells the listeners, as the browser does. */
function systemMotion(reduce: boolean) {
  const listeners = new Set<() => void>();
  const mq = {
    matches: reduce,
    addEventListener: (_: string, l: () => void) => { listeners.add(l); },
    removeEventListener: (_: string, l: () => void) => { listeners.delete(l); },
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mq));
  return { set(on: boolean) { mq.matches = on; for (const l of [...listeners]) l(); } };
}

/** An effect that writes down `ctx.reducedMotion` on each call. */
function probe() {
  const seen: boolean[] = [];
  const effect: Effect = { enter: (ctx) => { seen.push(ctx.reducedMotion); }, frame: (ctx) => { seen.push(ctx.reducedMotion); } };
  return { seen, effect };
}

describe('attachEffects and reduced motion', () => {
  it("the player's own setting wins over the system's", () => {
    systemMotion(false);
    const on = probe();
    const p1 = new StoryPlayer(fakeMap(), withProbe(), { reducedMotion: true });
    const stop1 = attachEffects(p1, p1.story, { probe: on.effect });
    expect(on.seen.length).toBeGreaterThan(0);
    expect(on.seen.every((r) => r)).toBe(true);
    stop1(); p1.destroy();

    systemMotion(true);
    const off = probe();
    const p2 = new StoryPlayer(fakeMap(), withProbe(), { reducedMotion: false });
    const stop2 = attachEffects(p2, p2.story, { probe: off.effect });
    expect(off.seen.length).toBeGreaterThan(0);
    expect(off.seen.every((r) => !r)).toBe(true);
    stop2(); p2.destroy();
  });

  it("with 'auto' the effects follow prefers-reduced-motion, also when it changes while they run", () => {
    const system = systemMotion(false);
    const { seen, effect } = probe();
    const p = new StoryPlayer(fakeMap(), withProbe());
    const stop = attachEffects(p, p.story, { probe: effect });
    expect(seen.at(-1)).toBe(false);
    system.set(true);
    p.seek(1);
    expect(seen.at(-1)).toBe(true);
    system.set(false);
    p.seek(2);
    expect(seen.at(-1)).toBe(false);
    stop(); p.destroy();
  });

  it("a setting given to the player after the effects are attached is followed", () => {
    systemMotion(false);
    const { seen, effect } = probe();
    const p = new StoryPlayer(fakeMap(), withProbe());
    const stop = attachEffects(p, p.story, { probe: effect });
    p.reducedMotion = true;
    p.seek(1);
    expect(seen.at(-1)).toBe(true);
    p.reducedMotion = 'auto';
    p.seek(2);
    expect(seen.at(-1)).toBe(false);
    stop(); p.destroy();
  });
});
