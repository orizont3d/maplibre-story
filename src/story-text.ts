// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The story as an ordered list of its steps: the text alternative to the map, and the elements a scroll
 * story watches. The current step carries `aria-current="step"`.
 */
import { el } from './dom.js';
import type { StoryPlayer } from './player.js';
import { resolveText } from './text.js';
import type { Story } from './types.js';

/** Options of `renderStoryText`. */
export interface StoryTextOptions {
  /** Preferred language (or languages, in order). Defaults to the player's, then the story's. */
  lang?: string | string[];
  /** Keeps the current step in sync with this player, and adds a "Show on map" button to each step. */
  player?: StoryPlayer;
  /** Heading level of the step titles, 2 to 6. Defaults to 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Adds the "Show on map" buttons when a player is given. Defaults to true; set false in scroll stories. */
  buttons?: boolean;
  /** Label for the list. Defaults to the story title, or "Story steps". */
  label?: string;
  /** Texts of the list, for another language: the button text, its accessible name (which starts with the button
   *  text, so speech input finds it) and the fallback step title. */
  labels?: Partial<StoryTextLabels>;
}

/** The texts of the step list, for another language. */
export interface StoryTextLabels {
  /** The text of each step's button. Default "Show on map". */
  show: string;
  /** The accessible name of a step's button: receives the 1-based step number and the title (or null). */
  showStep: (n: number, title: string | null) => string;
  /** The heading of a step with no title: receives the 1-based step number. */
  step: (n: number) => string;
}

const DEFAULT_TEXT_LABELS: StoryTextLabels = {
  show: 'Show on map',
  showStep: (n, title) => `Show on map: step ${n}${title ? `, ${title}` : ''}`,
  step: (n) => `Step ${n}`,
};

/** The list made by `renderStoryText`. */
export interface StoryText {
  /** The `<ol>` element. */
  element: HTMLOListElement;
  /** The `<li>` elements, one per step, in order (pass them to `player.observe` for scroll mode). */
  items: HTMLLIElement[];
  /** Marks step i as the current one. */
  setCurrent(i: number): void;
  /** Removes the list and stops following the player. */
  destroy(): void;
}

/**
 * Adds the story's steps as an ordered list at the end of `container`: each step's title as a heading and its text
 * as paragraphs. With a player, the list follows the current step and each step gets a button that goes to it.
 */
export function renderStoryText(container: HTMLElement, story: Story, options: StoryTextOptions = {}): StoryText {
  const doc = container.ownerDocument;
  const player = options.player;
  const lang = options.lang ?? player?.lang;
  const level = options.headingLevel ?? 3;
  const label = options.label ?? resolveText(story.title, lang, story) ?? 'Story steps';
  const L = { ...DEFAULT_TEXT_LABELS, ...options.labels };
  const list = el(doc, 'ol', { class: 'maplibre-story-steps', 'aria-label': label });
  const unsubs: Array<() => void> = [];

  const items = story.steps.map((step, i) => {
    const li = el(doc, 'li', { class: 'maplibre-story-step', 'data-step': String(i) });
    const title = resolveText(step.title, lang, story);
    const text = resolveText(step.text, lang, story);
    li.append(el(doc, `h${level}` as 'h3', {}, title ?? L.step(i + 1)));
    if (text !== null) {
      for (const para of text.split(/\n{2,}/)) li.append(el(doc, 'p', {}, para));
    }
    if (player && options.buttons !== false) {
      const b = el(doc, 'button', { type: 'button', class: 'maplibre-story-goto', 'aria-label': L.showStep(i + 1, title) }, L.show);
      const go = () => player.goTo(i);
      b.addEventListener('click', go);
      unsubs.push(() => b.removeEventListener('click', go));
      li.append(b);
    }
    list.append(li);
    return li;
  });

  const setCurrent = (i: number) => {
    items.forEach((li, k) => {
      if (k === i) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
  };
  setCurrent(player?.index ?? 0);
  if (player) unsubs.push(player.on('step', (e) => setCurrent(e.index)));
  container.append(list);

  return {
    element: list,
    items,
    setCurrent,
    destroy() {
      for (const u of unsubs) u();
      list.remove();
    },
  };
}
