// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * Previous / play-pause / next buttons for a story, as a MapLibre control (`map.addControl`). Left and right
 * arrows move between steps and Space plays or pauses while focus is in the control (or in `keyboardTarget`).
 * A polite live region announces each step.
 */
import { el, visuallyHidden } from './dom.js';
import type { StoryPlayer } from './player.js';

/** The texts of the control, for another language. */
export interface StoryControlLabels {
  /** The accessible name of the button group. Default "Story controls". */
  group: string;
  /** The name of the previous step button. Default "Previous step". */
  previous: string;
  /** The name of the next step button. Default "Next step". */
  next: string;
  /** The name of the play / pause button while the story is stopped. Default "Play story". */
  play: string;
  /** The name of the play / pause button while the story plays. Default "Pause story". */
  pause: string;
  /** The announcement for a step: receives the 1-based number, the count and the title (or null). */
  announce: (n: number, count: number, title: string | null) => string;
}

/** Options of `new StoryControl(player, options)`. */
export interface StoryControlOptions {
  /** Texts for another language; the ones left out keep their English default. */
  labels?: Partial<StoryControlLabels>;
  /** Another element that also takes the arrow and Space keys (for example the story text column). */
  keyboardTarget?: HTMLElement;
}

const DEFAULT_LABELS: StoryControlLabels = {
  group: 'Story controls',
  previous: 'Previous step',
  next: 'Next step',
  play: 'Play story',
  pause: 'Pause story',
  announce: (n, count, title) => `Step ${n} of ${count}${title ? `: ${title}` : ''}`,
};

const ICONS = {
  previous: '<path d="M15 6 9 12l6 6" />',
  next: '<path d="m9 6 6 6-6 6" />',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" />',
  pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" />',
};
const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

/** Previous, play / pause and next buttons for a `StoryPlayer`, as a MapLibre control: `map.addControl(new StoryControl(player))`. */
export class StoryControl {
  /** The player the buttons drive. */
  readonly player: StoryPlayer;
  /** The texts in use: the defaults with `options.labels` over them. */
  readonly labels: StoryControlLabels;
  #keyboardTarget: HTMLElement | undefined;
  #root: HTMLDivElement | null = null;
  #prev: HTMLButtonElement | null = null;
  #play: HTMLButtonElement | null = null;
  #next: HTMLButtonElement | null = null;
  #status: HTMLSpanElement | null = null;
  #live: HTMLDivElement | null = null;
  #unsubs: Array<() => void> = [];

  constructor(player: StoryPlayer, options: StoryControlOptions = {}) {
    this.player = player;
    this.labels = { ...DEFAULT_LABELS, ...options.labels };
    this.#keyboardTarget = options.keyboardTarget;
  }

  /** The control's element once added (or after `onAdd()` with no map). */
  get element(): HTMLDivElement | null {
    return this.#root;
  }

  /**
   * The MapLibre `IControl` member: builds the buttons, the step count and the live region, starts following the
   * player and the keys, and returns the control's element. Without a map it uses the global `document`.
   */
  onAdd(map?: { getContainer(): HTMLElement }): HTMLElement {
    const doc = map?.getContainer().ownerDocument ?? document;
    const L = this.labels;
    const root = el(doc, 'div', { class: 'maplibregl-ctrl maplibregl-ctrl-group maplibre-story-control', role: 'group', 'aria-label': L.group });
    const button = (cls: string, label: string, svg: string) => {
      const b = el(doc, 'button', { type: 'button', class: cls, 'aria-label': label, title: label });
      b.innerHTML = icon(svg);
      return b;
    };
    this.#prev = button('maplibre-story-prev', L.previous, ICONS.previous);
    this.#play = button('maplibre-story-play', L.play, ICONS.play);
    this.#next = button('maplibre-story-next', L.next, ICONS.next);
    this.#status = el(doc, 'span', { class: 'maplibre-story-status', 'aria-hidden': 'true' });
    Object.assign(this.#status.style, { display: 'block', padding: '2px 4px', font: '12px/1.4 system-ui, sans-serif', textAlign: 'center', color: '#1f1d24' }); // the group is white in every theme
    this.#live = el(doc, 'div', { class: 'maplibre-story-live', 'aria-live': 'polite', 'aria-atomic': 'true' });
    visuallyHidden(this.#live);
    root.append(this.#prev, this.#play, this.#next, this.#status, this.#live);

    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      t.addEventListener(type, fn as EventListener);
      this.#unsubs.push(() => t.removeEventListener(type, fn as EventListener));
    };
    on(this.#prev, 'click', () => { if (this.player.index > 0) this.player.prev(); });
    on(this.#next, 'click', () => { if (this.player.index < this.player.length - 1) this.player.next(); });
    on(this.#play, 'click', () => this.player.toggle());
    on(root, 'keydown', this.#onKey);
    if (this.#keyboardTarget) on(this.#keyboardTarget, 'keydown', this.#onKey);

    const p = this.player;
    this.#unsubs.push(
      p.on('step', (e) => { this.#update(); this.#announce(e.index, e.title); }),
      p.on('play', () => this.#update()),
      p.on('pause', () => this.#update()),
      p.on('end', () => this.#update()),
    );
    this.#root = root;
    this.#update();
    return root;
  }

  /** The MapLibre `IControl` member: stops following the player and the keys, and removes the control's element. */
  onRemove(): void {
    for (const u of this.#unsubs) u();
    this.#unsubs = [];
    this.#root?.remove();
    this.#root = null;
  }

  #onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const p = this.player;
    if (e.key === 'ArrowLeft') { if (p.index > 0) p.prev(); }
    else if (e.key === 'ArrowRight') { if (p.index < p.length - 1) p.next(); }
    else if (e.key === ' ' || e.key === 'Spacebar') {
      // Space on a focused button already clicks it.
      if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON' && this.#root?.contains(e.target)) return;
      p.toggle();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  #update() {
    const p = this.player, L = this.labels;
    if (!this.#play || !this.#prev || !this.#next || !this.#status) return;
    const playing = p.playing;
    this.#play.setAttribute('aria-label', playing ? L.pause : L.play);
    this.#play.title = playing ? L.pause : L.play;
    this.#play.innerHTML = icon(playing ? ICONS.pause : ICONS.play);
    this.#prev.setAttribute('aria-disabled', String(p.index === 0));
    this.#next.setAttribute('aria-disabled', String(p.index === p.length - 1));
    this.#status.textContent = `${p.index + 1} / ${p.length}`;
  }

  #announce(i: number, title: string | null) {
    if (this.#live) this.#live.textContent = this.labels.announce(i + 1, this.player.length, title);
  }
}
