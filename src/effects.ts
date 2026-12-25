// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * Effects: what a step shows beyond layer states and camera (a chart, a counter, lights at night, a 3D layer...).
 * A step names its effects in `x-effects`, `{ "<name>": <params> }`. Each name is a plugin given by the page:
 * `enter` when its step starts, `frame` on every frame of that step (seconds into the step, its share 0..1), `leave`
 * when the step ends. The same plugins run in the page and in the video, so both show the same thing.
 * A name with no plugin is skipped and reported once through `onMissing`.
 */
import type { StoryPlayer } from './player.js';
import { stepStart } from './timeline.js';
import type { Story } from './types.js';

/** What an effect receives on each call; `P` is the type of its params. */
export interface EffectContext<P = unknown> {
  /** The player's map. */
  map: unknown;
  /** The story being played. */
  story: Story;
  /** The step's index. */
  index: number;
  /** What the step gave the effect. */
  params: P;
  /** The language of `options.lang`; "en" when it is not given. */
  lang: string;
  /** The step's own element in the page, if any (for an effect that adds text or a chart to the card). */
  card?: HTMLElement;
  /** True when the player is in reduced motion (`player.reducedMotion`) at the time of the call: its own setting, or
   *  `prefers-reduced-motion` while that setting is `'auto'` (the default). */
  reducedMotion: boolean;
}

/** An effect plugin, named by the steps in `x-effects`. Every hook is optional. */
export interface Effect<P = unknown> {
  /** Called when a step that names the effect becomes the current step. */
  enter?(ctx: EffectContext<P>): void;
  /** Called on each player frame of that step: `seconds` since the step's start and their share of its duration, 0..1. */
  frame?(ctx: EffectContext<P>, seconds: number, share: number): void;
  /** Called when another step becomes current, and when the effects are stopped. */
  leave?(ctx: EffectContext<P>): void;
}

/** Options of `attachEffects`. */
export interface EffectsOptions {
  /** The language given to each effect as `ctx.lang`. Defaults to "en". */
  lang?: string;
  /** The card of a step, for effects that draw into it. */
  cardOf?: (index: number) => HTMLElement | undefined;
  /** Called once per effect name that has no plugin, with the name and the index of the first step that asked for it. */
  onMissing?: (name: string, index: number) => void;
}

/** The effects step `index` names in `x-effects`, by name; an empty object when it names none or there is no such step. */
export function effectsOf(story: Story, index: number): Record<string, unknown> {
  const e = (story.steps[index] as unknown as Record<string, unknown>)?.['x-effects'];
  return e && typeof e === 'object' ? (e as Record<string, unknown>) : {};
}

/** Runs the effects of the current step on the player's clock. Returns a function that stops them. */
export function attachEffects(player: StoryPlayer, story: Story, plugins: Record<string, Effect>, options: EffectsOptions = {}): () => void {
  const reported = new Set<string>();
  let current = -1;
  let live: { effect: Effect; ctx: EffectContext }[] = [];
  const leave = (): void => { for (const { effect, ctx } of live) effect.leave?.(ctx); live = []; };
  const enter = (i: number): void => {
    leave(); current = i;
    for (const [name, params] of Object.entries(effectsOf(story, i))) {
      if (params === false || params === null) continue;
      const effect = plugins[name];
      if (!effect) { if (!reported.has(name)) { reported.add(name); options.onMissing?.(name, i); } continue; }
      const ctx: EffectContext = {
        map: player.map, story, index: i, params, lang: options.lang ?? 'en', card: options.cardOf?.(i),
        // read on each call: the player's own setting wins, 'auto' follows the system as it changes
        get reducedMotion() { return player.reducedMotion; },
      };
      effect.enter?.(ctx); live.push({ effect, ctx });
    }
  };
  const tick = (time: number, index: number): void => {
    if (index !== current) enter(index);
    const local = Math.max(0, time - stepStart(story, index)), dur = story.steps[index]?.duration ?? 1;
    for (const { effect, ctx } of live) effect.frame?.(ctx, local, Math.min(1, local / dur));
  };
  const offs = [
    player.on('progress', (e) => tick(e.time, e.index)),
    player.on('step', () => tick(player.time, player.index)),
  ];
  tick(player.time, player.index);
  return () => { for (const off of offs) off(); leave(); };
}
