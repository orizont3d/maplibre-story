// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * Motions inside a step (extension `x-motion`), as pure functions of the time in the step: the same t gives the same
 * frame, live and in a video. No bounce or overshoot: values settle, never pass their target.
 * And `x-fit`: a step may give a box instead of a fixed camera, fitted to the map's size (one story, any format).
 */
import type { StoryMap } from './map.js';
import type { Step, Story, StoryCamera } from './types.js';

/** One motion of a step. Times are seconds from the start of the step. */
export type Motion =
  /** A line layer whose source has `lineMetrics: true` draws itself along its length. */
  | { type: 'outline'; layer: string; color: string; start: number; end: number }
  /** A layer appears nearest first: each feature fades in when a front reaches its `key` (a number property). */
  | { type: 'reveal'; layer: string; property: string; key?: string; max: number; fade?: number; start: number; end: number }
  /** A numeric paint property (an opacity) moves from one value to another. */
  | { type: 'fade'; layer: string; property: string; from: number; to: number; start: number; end: number }
  /** A number settling from one value to another, for a text (`{n}`); drawn by the page or a recorder, not on the map. */
  | { type: 'count'; zone: number; from: number; to: number; start: number; end: number; locale?: string };

/** x clamped to 0..1. NaN is returned as NaN. */
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Where `t` is between `start` and `end`, 0 to 1. */
export function progress(t: number, start: number, end: number): number {
  if (end <= start) return t >= start ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

/** Ease-out (cubic): fast, then settles; never past 1. */
export const settle = (p: number): number => 1 - Math.pow(1 - clamp01(p), 3);

/** A number settling from `from` to `to`, rounded. */
export const countAt = (from: number, to: number, p: number): number => Math.round(from + (to - from) * settle(p));

/** A `count` motion's number as text, the same on the page's card and on the video's frame: in the motion's
 *  `locale`, else in the page language (`lang`), else in "en-US". */
export const formatCount = (n: number, locale: string | undefined, lang: string | undefined): string =>
  new Intl.NumberFormat(locale ?? (lang || 'en-US')).format(n);

/** A value settling from `from` to `to`. */
export const tween = (from: number, to: number, p: number): number => from + (to - from) * settle(p);

/** A `line-gradient` that shows the first `p` of each line. */
export function outlineGradient(p: number, color: string): unknown[] {
  const q = Math.min(1, Math.max(1e-6, settle(p)));
  if (q >= 1) return ['step', ['line-progress'], color, 1, color];
  return ['step', ['line-progress'], color, q, 'rgba(0,0,0,0)'];
}

/** The opacity of each feature while a front moves from 0 past `max` over the values of `key`: nearest first. */
export function revealOpacity(p: number, max: number, key = 'd', fade = max / 8): unknown[] {
  const front = settle(p) * (max + fade);
  return ['min', 1, ['max', 0, ['/', ['-', front, ['to-number', ['get', key], 0]], Math.max(fade, 1e-9)]]];
}

/** The motions of a step (`x-motion`), or none. */
export const motionsOf = (step: Step): Motion[] => ((step as unknown as Record<string, unknown>)['x-motion'] as Motion[] | undefined) ?? [];

/** When the last motion of a step ends, seconds from its start (0 if none). */
export const motionEnd = (step: Step): number => motionsOf(step).reduce((a, m) => Math.max(a, m.end), 0);

/** The paint properties the motions of a story change, per layer. */
export function motionProperties(story: Story): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const st of story.steps) for (const m of motionsOf(st)) {
    if (m.type === 'count') continue;
    const prop = m.type === 'outline' ? 'line-gradient' : m.property;
    if (!out.has(m.layer)) out.set(m.layer, new Set());
    out.get(m.layer)!.add(prop);
  }
  return out;
}

/** Puts a step's motions where they are `local` seconds into the step; with `reducedMotion`, at their end. */
export function applyMotions(map: StoryMap, step: Step, local: number, options: { reducedMotion?: boolean } = {}): void {
  for (const m of motionsOf(step)) {
    if (m.type === 'count') continue;
    if (!map.getLayer(m.layer)) continue;
    const p = options.reducedMotion ? 1 : progress(local, m.start, m.end);
    if (m.type === 'outline') map.setPaintProperty(m.layer, 'line-gradient', outlineGradient(p, m.color));
    else if (m.type === 'reveal') map.setPaintProperty(m.layer, m.property, revealOpacity(p, m.max, m.key, m.fade));
    else map.setPaintProperty(m.layer, m.property, tween(m.from, m.to, p));
  }
}

/** Pixels kept free around a fitted box: one number, or per side. */
export type Padding = number | { top: number; bottom: number; left: number; right: number };

interface FitMap { cameraForBounds(b: [[number, number], [number, number]], o?: { padding?: Padding }): { center?: unknown; zoom?: number } | undefined }

/** The story with each `x-fit` box (`[[west, south], [east, north]]`) turned into a camera for this map's size. */
export function fitStory(map: unknown, story: Story, padding: Padding = 40): Story {
  const m = map as FitMap;
  if (typeof m.cameraForBounds !== 'function') return story;
  const steps = story.steps.map((s) => {
    const box = (s as unknown as Record<string, unknown>)['x-fit'] as [[number, number], [number, number]] | undefined;
    if (!box) return s;
    const cam = m.cameraForBounds(box, { padding });
    if (!cam || !cam.center || cam.zoom === undefined) return s;
    const c = cam.center as { lng: number; lat: number };
    const camera: StoryCamera = { ...s.camera, center: [c.lng, c.lat], zoom: cam.zoom };
    return { ...s, camera };
  });
  return { ...story, steps };
}
