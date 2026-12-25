// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * Plays a story on a MapLibre map. Every frame the camera is `map.jumpTo(cameraAt(story, t))`, the same
 * function a video export uses, so live and exported frames match.
 */
import { Emitter } from './emitter.js';
import { FLIGHT_EASE } from './ease.js';
import { DEFAULT_VIEWPORT, flightPath, type FlightPath } from './flight.js';
import { LayerStates, OPACITY_PROPERTIES } from './layers.js';
import { applyMotions, motionEnd, motionProperties } from './motion.js';
import type { StoryMap } from './map.js';
import { resolveText } from './text.js';
import { cameraAt, flightSeconds, layerStateAt, stepAt, stepCamera, stepStart, storyLayerIds, totalSeconds } from './timeline.js';
import type { CameraOptions, LayerState, Step, Story, Viewport } from './types.js';

/** How a story moves on: `timed` on its own clock, `manual` one step per `next()` / `prev()`, `scroll` with the page's scroll. */
export type StoryMode = 'timed' | 'manual' | 'scroll';

/** Options of `new StoryPlayer(map, story, options)`. */
export interface StoryPlayerOptions {
  /** Preferred language (or languages, in order) for multilingual texts. */
  lang?: string | string[];
  /**
   * `timed` (default): `play()` runs the whole story. `manual`: each `next()` / `prev()` flies to a step and
   * holds. `scroll`: the step whose element crosses the middle of the viewport becomes the current step.
   */
  mode?: StoryMode;
  /** `true` cuts between steps, `false` always flies, `'auto'` (default) follows `prefers-reduced-motion`. */
  reducedMotion?: boolean | 'auto';
  /** Elements, one per step in order, watched in `scroll` mode. Can also be given later with `observe()`. */
  scrollElements?: ArrayLike<Element>;
  /** Fixed viewport for the flight path. Defaults to the map container's size. */
  viewport?: Viewport;
  /**
   * When a step's layer states are set: `'start'` (default) as the step begins, `'after-flight'` once the camera has
   * arrived, so one thing moves at a time. A story can ask for it too, with `"x-layers": "after-flight"`.
   */
  layers?: 'start' | 'after-flight';
  /**
   * `false`: the player never moves the camera; another renderer on the same map does (a scene engine that flies to
   * the steps itself). The player still keeps the time, the step, the layer states and the events. Defaults to true.
   */
  camera?: boolean;
}

/** The payload of the `step` event, and what `stepInfo` returns. */
export interface StepEvent {
  /** The step's index. */
  index: number;
  /** The step as the story has it. */
  step: Step;
  /** The step title in the chosen language, or null. */
  title: string | null;
  /** The step text in the chosen language, or null. */
  text: string | null;
}

/** The events of a `StoryPlayer` by name, with their payloads. Listen with `player.on(name, listener)`; times are in seconds. */
export interface StoryPlayerEvents {
  [key: string]: unknown;
  /** The current step changed. */
  step: StepEvent;
  /** The player drew a frame: the current time, the story's length and the current step's index. */
  progress: { time: number; total: number; index: number };
  /** The clock started. */
  play: { time: number };
  /** The clock stopped: on `pause()`, when a step reached by `goTo` holds, or at the end. */
  pause: { time: number };
  /** The story reached its end; comes right after `pause`. */
  end: { time: number };
  /** A step's layer states are on the map: at its start, or after its flight with `layers: 'after-flight'`. */
  layers: { index: number };
  /** The reader set some layers on the current step (`setLayers`, from an `x-choices` button). */
  choice: { index: number };
}

interface Transition {
  path: FlightPath;
  elapsed: number;
  seconds: number;
  index: number;
  resume: boolean;
}

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

let settingOf: (player: StoryPlayer) => boolean | 'auto' = () => 'auto';
/** The reduced motion setting a player has (`true`, `false` or `'auto'`), where the `reducedMotion` getter resolves
 *  'auto'. For the page of this package, which restores it after a cut; not exported by the package. */
export const reducedMotionSetting = (player: StoryPlayer): boolean | 'auto' => settingOf(player);

/**
 * Plays a story on a map: keeps the time and the current step, moves the camera, sets the steps' layer states and
 * motions, and emits `StoryPlayerEvents`. The constructor throws when the story has no steps.
 */
export class StoryPlayer extends Emitter<StoryPlayerEvents> {
  /** The map the story plays on. */
  readonly map: StoryMap;
  readonly #cameraOn: boolean;
  /** The story being played. */
  readonly story: Story;
  /** How the story moves on; `timed` unless the options say otherwise. */
  readonly mode: StoryMode;
  /** The preferred languages, in order; empty when none was given. */
  readonly lang: string[];

  #time = 0;
  #index = 0;
  #playing = false;
  #stopAt: number | null = null;
  #transition: Transition | null = null;
  #camera: CameraOptions;
  #frame: number | null = null;
  #last = 0;
  #layers: LayerStates;
  #layerIds: string[];
  #reduced: boolean | 'auto';
  #media: MediaQueryList | null = null;
  #onMedia = () => { if (this.#reduced === 'auto' && this.reducedMotion && this.#transition) this.#finishTransition(); };
  #observer: IntersectionObserver | null = null;
  #viewport: Viewport | undefined;
  #destroyed = false;
  #motionProps: Map<string, Set<string>>;
  #motionOriginal = new Map<string, unknown>();
  #afterFlight: boolean;
  #layerIndex = 0;

  static { settingOf = (player) => player.#reduced; }

  constructor(map: StoryMap, story: Story, options: StoryPlayerOptions = {}) {
    super();
    this.#cameraOn = options.camera !== false;
    if (!story || !Array.isArray(story.steps) || story.steps.length === 0) throw new Error('StoryPlayer needs a story with at least one step');
    this.map = map;
    this.story = story;
    this.mode = options.mode ?? 'timed';
    this.lang = typeof options.lang === 'string' ? [options.lang] : [...(options.lang ?? [])];
    this.#reduced = options.reducedMotion ?? 'auto';
    this.#viewport = options.viewport;
    this.#layers = new LayerStates(map);
    this.#layerIds = storyLayerIds(story);
    this.#afterFlight = (options.layers ?? ((story as unknown as Record<string, unknown>)['x-layers'] === 'after-flight' ? 'after-flight' : 'start')) === 'after-flight';
    if (this.#reduced === 'auto' && typeof globalThis.matchMedia === 'function') {
      this.#media = globalThis.matchMedia(REDUCE_QUERY);
      this.#media.addEventListener?.('change', this.#onMedia);
    }
    this.#motionProps = motionProperties(story);
    for (const [id, props] of this.#motionProps) if (map.getLayer(id)) for (const p of props) this.#motionOriginal.set(`${id}\u0000${p}`, map.getPaintProperty(id, p));
    this.#camera = stepCamera(story.steps[0]!);
    this.#layers.apply(this.#layerIds, layerStateAt(story, 0));
    this.#motions(0);
    if (options.camera !== false) map.jumpTo(this.#camera);
    if (options.scrollElements) this.observe(options.scrollElements);
  }

  /** True when the player cuts between steps instead of flying. */
  get reducedMotion(): boolean {
    if (this.#reduced !== 'auto') return this.#reduced;
    return this.#media?.matches ?? false;
  }
  /** `true` cuts between steps, `false` always flies, `'auto'` follows `prefers-reduced-motion`. Turning it on lands a flight started by `goTo` at once. */
  set reducedMotion(value: boolean | 'auto') {
    this.#reduced = value;
    if (value === 'auto' && !this.#media && typeof globalThis.matchMedia === 'function') {
      this.#media = globalThis.matchMedia(REDUCE_QUERY);
      this.#media.addEventListener?.('change', this.#onMedia);
    }
    if (this.reducedMotion && this.#transition) this.#finishTransition();
  }

  /** The current time, seconds from the start of the story. */
  get time(): number { return this.#time; }
  /** The story's length in seconds. */
  get total(): number { return totalSeconds(this.story); }
  /** The index of the current step. */
  get index(): number { return this.#index; }
  /** True while the clock runs: after `play()`, and while a step reached by `goTo` runs its flight and motions. */
  get playing(): boolean { return this.#playing; }
  /** The number of steps. */
  get length(): number { return this.story.steps.length; }

  /** The title and text of step i in the player's language. */
  stepInfo(i = this.#index): StepEvent {
    const step = this.story.steps[i]!;
    return { index: i, step, title: resolveText(step.title, this.lang, this.story), text: resolveText(step.text, this.lang, this.story) };
  }

  #options() {
    return { reducedMotion: this.reducedMotion, viewport: this.#currentViewport() };
  }

  #currentViewport(): Viewport {
    if (this.#viewport) return this.#viewport;
    const c = this.map.getContainer?.();
    const width = c?.clientWidth ?? 0, height = c?.clientHeight ?? 0;
    return width > 0 && height > 0 ? { width, height } : DEFAULT_VIEWPORT;
  }

  /** Runs the story from the current time to the end. At the end, starts over. */
  play(): void {
    if (this.#destroyed || this.#playing) return;
    if (this.#time >= this.total) this.#seekTime(0);
    this.#stopAt = null;
    this.#playing = true;
    this.emit('play', { time: this.#time });
    this.#startLoop();
  }

  /** Stops all motion. A flight in progress lands on its step at once. */
  pause(): void {
    if (this.#transition) this.#finishTransition(false);
    const was = this.#playing;
    this.#playing = false;
    this.#stopAt = null;
    this.#stopLoop();
    if (was) this.emit('pause', { time: this.#time });
  }

  /** Toggles between play and pause. */
  toggle(): void {
    if (this.#playing) this.pause();
    else this.play();
  }

  /** Jumps to second t (no flight). Keeps playing if it was. */
  seek(t: number): void {
    if (this.#transition) this.#transition = null;
    this.#stopAt = null;
    this.#seekTime(t);
  }

  /** Goes to the next step, as `goTo(index + 1)`; on the last step it stays there. */
  next(): void { this.goTo(this.#index + 1); }
  /** Goes to the previous step, as `goTo(index - 1)`; on the first step it stays there. */
  prev(): void { this.goTo(this.#index - 1); }

  /**
   * Goes to step i. To the next step it flies the story's own flight; to any other step it flies straight from
   * the current view. Under reduced motion it cuts. In `timed` mode a playing story keeps playing from there.
   */
  goTo(i: number): void {
    if (this.#destroyed) return;
    const n = this.story.steps.length;
    const target = Math.max(0, Math.min(n - 1, Math.trunc(i)));
    const resume = this.mode === 'timed' && this.#playing;
    const opts = this.#options();
    const hold = (k: number) => this.#hold(k);

    if (target === this.#index && !this.#transition) {
      if (this.#time < hold(target) && !this.#playing && !opts.reducedMotion) {
        this.#stopAt = hold(target);
        this.#run();
      }
      return;
    }
    this.#transition = null;

    if (opts.reducedMotion) {
      this.#seekTime(hold(target));
      return;
    }
    // Another owner moves the camera (`camera: false`): no flight and no hold to run, the step at once.
    if (!this.#cameraOn) {
      this.#stopAt = null;
      this.#seekTime(stepStart(this.story, target));
      return;
    }

    const atHold = this.#time >= hold(this.#index) - 1e-9;
    if (target === this.#index + 1 && atHold) {
      // The story's own flight, frame by frame from the timeline.
      this.#time = stepStart(this.story, target);
      this.#stopAt = resume ? null : hold(target);
      this.#render();
      this.#run();
      return;
    }

    // Any other jump: a direct flight from where the camera is now.
    const path = flightPath(this.#camera, stepCamera(this.story.steps[target]!), opts.viewport);
    const step = this.story.steps[target]!;
    const seconds = Math.min(6, Math.max(0.6, path.length / 1.2), step.duration / 2 || 0.6);
    this.#playing = false;
    this.#stopAt = null;
    this.#transition = { path, elapsed: 0, seconds, index: target, resume };
    this.#time = stepStart(this.story, target);
    this.#setIndex(target);
    this.#startLoop();
  }

  /** Where a step reached by Next, Previous or a jump stops: after its flight and its motions. */
  #hold(k: number): number {
    const step = this.story.steps[k]!;
    return stepStart(this.story, k) + Math.min(step.duration, Math.max(flightSeconds(this.story, k, this.#options()), motionEnd(step)));
  }

  /** The motions (`x-motion`) of the current step at the current time; the other motion properties as the style had them. */
  #motions(i: number) {
    if (this.#chosen) return; // the reader's choice on this step stands until the next step
    const step = this.story.steps[i]!;
    for (const [key, value] of this.#motionOriginal) {
      const [id, prop] = key.split('\u0000') as [string, string];
      const own = ((step as unknown as Record<string, unknown>)['x-motion'] as { layer?: string; property?: string; type: string }[] | undefined)
        ?.some((m) => m.layer === id && (m.type === 'outline' ? 'line-gradient' : m.property) === prop);
      const opacity = (OPACITY_PROPERTIES[this.map.getLayer(id)?.type ?? ''] ?? []).includes(prop); // those follow the layer states
      if (!own && !opacity) this.map.setPaintProperty(id, prop, value);
    }
    applyMotions(this.map, step, this.#time - stepStart(this.story, i), { reducedMotion: this.reducedMotion });
  }

  #run() {
    if (!this.#playing) {
      this.#playing = true;
      this.emit('play', { time: this.#time });
    }
    this.#startLoop();
  }

  #finishTransition(resume = true) {
    const tr = this.#transition;
    if (!tr) return;
    this.#transition = null;
    this.#seekTime(stepStart(this.story, tr.index) + flightSeconds(this.story, tr.index, this.#options()));
    if (resume && tr.resume) this.play();
    else if (resume && !this.reducedMotion && this.#hold(tr.index) > this.#time + 1e-9) {
      // landed by a jump: the step's motions still run, then it holds
      this.#stopAt = this.#hold(tr.index);
      this.#run();
    }
  }

  #seekTime(t: number) {
    this.#time = Math.min(Math.max(Number.isFinite(t) ? t : 0, 0), this.total);
    this.#render();
  }

  #render() {
    this.#applyCamera(cameraAt(this.story, this.#time, this.#options()));
    this.#setIndex(stepAt(this.story, this.#time).index);
    if (this.#afterFlight && !this.#transition) {
      const i = this.#index, landed = this.#time - stepStart(this.story, i) >= flightSeconds(this.story, i, this.#options()) - 1e-6;
      if (landed) this.#applyLayers(i);
    }
    this.#motions(this.#index);
    this.emit('progress', { time: this.#time, total: this.total, index: this.#index });
  }

  #applyCamera(cam: CameraOptions) {
    this.#camera = cam;
    if (this.#cameraOn) this.map.jumpTo(cam);
  }

  #setIndex(i: number) {
    if (i === this.#index) return;
    this.#index = i;
    this.#chosen = false;
    if (!this.#afterFlight) this.#applyLayers(i);
    this.emit('step', this.stepInfo(i));
  }

  /**
   * Sets some layers apart from the current step's states, for a choice the reader makes on that step (`x-choices`).
   * The next step sets its own states again.
   */
  setLayers(states: Readonly<Record<string, LayerState>>): void {
    const base = layerStateAt(this.story, this.#index);
    const merged: Record<string, LayerState> = { ...base };
    for (const [id, st] of Object.entries(states)) merged[id] = { ...base[id], ...st };
    for (const key of this.#motionOriginal.keys()) this.#layers.forget(key.split('\u0000')[0]!);
    this.#layers.apply(this.#layerIds, merged);
    this.#layerIndex = this.#index;
    this.#chosen = true;
    this.emit('choice', { index: this.#index });
  }
  #chosen = false;

  /** The layer states of step i (once per step: a motion may have moved an opacity away from its state, so those layers are set again). */
  #applyLayers(i: number) {
    if (i === this.#layerIndex) return;
    this.#layerIndex = i;
    this.#chosen = false;
    for (const key of this.#motionOriginal.keys()) this.#layers.forget(key.split('\u0000')[0]!);
    this.#layers.apply(this.#layerIds, layerStateAt(this.story, i));
    this.emit('layers', { index: i });
  }

  #startLoop() {
    if (this.#frame !== null || typeof globalThis.requestAnimationFrame !== 'function') return;
    this.#last = performance.now();
    this.#frame = globalThis.requestAnimationFrame(this.#tick);
  }

  #stopLoop() {
    if (this.#frame !== null) globalThis.cancelAnimationFrame(this.#frame);
    this.#frame = null;
  }

  #tick = () => {
    this.#frame = null;
    if (this.#destroyed) return;
    const now = performance.now();
    // A long gap (a hidden tab) does not skip the story ahead by more than a few frames.
    const dt = Math.min(0.1, Math.max(0, (now - this.#last) / 1000));
    this.#last = now;

    const tr = this.#transition;
    if (tr) {
      tr.elapsed += dt;
      if (tr.elapsed >= tr.seconds) this.#finishTransition();
      else {
        this.#applyCamera(tr.path.at(FLIGHT_EASE(tr.elapsed / tr.seconds)));
        this.emit('progress', { time: this.#time, total: this.total, index: this.#index });
      }
    } else if (this.#playing) {
      let t = this.#time + dt;
      let stop = false, ended = false;
      if (this.#stopAt !== null && t >= this.#stopAt) { t = this.#stopAt; stop = true; }
      if (t >= this.total) { t = this.total; stop = true; ended = true; }
      this.#time = t;
      this.#render();
      if (stop) {
        this.#playing = false;
        this.#stopAt = null;
        this.emit('pause', { time: t });
        if (ended) this.emit('end', { time: t });
      }
    }
    if ((this.#transition || this.#playing) && this.#frame === null) this.#frame = globalThis.requestAnimationFrame(this.#tick);
  };

  /**
   * Watches one element per step (in step order, or with a `data-step` index); the element crossing the
   * middle of the viewport becomes the current step. Used by `scroll` mode.
   */
  observe(elements: ArrayLike<Element>): void {
    this.#observer?.disconnect();
    if (typeof globalThis.IntersectionObserver !== 'function') {
      console.warn('[maplibre-story] IntersectionObserver is not available; scroll mode is off.');
      return;
    }
    const list = Array.from(elements);
    const indexOf = (el: Element) => {
      const d = el.getAttribute('data-step');
      return d !== null && d !== '' && Number.isFinite(Number(d)) ? Number(d) : list.indexOf(el);
    };
    this.#observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) this.goTo(indexOf(e.target));
      },
      { rootMargin: '-50% 0px -50% 0px', threshold: 0 },
    );
    for (const el of list) this.#observer.observe(el);
  }

  /** Stops, disconnects the scroll observer, removes listeners and puts the story's layers back as the style had them. */
  destroy(): void {
    if (this.#destroyed) return;
    this.pause();
    this.#destroyed = true;
    this.#observer?.disconnect();
    this.#observer = null;
    this.#media?.removeEventListener?.('change', this.#onMedia);
    this.#layers.restore();
    for (const [key, value] of this.#motionOriginal) { const [id, prop] = key.split('\u0000') as [string, string]; if (this.map.getLayer(id)) this.map.setPaintProperty(id, prop, value); }
    this.clearListeners();
  }
}
