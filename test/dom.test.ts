// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderStoryText, StoryControl, StoryPlayer } from '../src/index.js';
import { fakeMap, loadExample, tinyStory } from './helpers.js';

afterEach(() => { document.body.innerHTML = ''; });

const key = (target: Element, k: string) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};

describe('renderStoryText', () => {
  it('renders an ordered list of the steps with titles and texts in the chosen language', () => {
    const box = document.createElement('div');
    const t = renderStoryText(box, loadExample(), { lang: 'fr' });
    expect(t.element.tagName).toBe('OL');
    expect(t.element.getAttribute('aria-label')).toBe('Quatre capitales européennes');
    expect(t.items).toHaveLength(4);
    expect(t.items[2]!.querySelector('h3')!.textContent).toBe('Vienna');
    expect(t.items[2]!.querySelector('p')!.textContent).toContain('Danube');
    expect(t.items[2]!.querySelector('p')!.textContent).toContain('capitale');
    expect(t.items[0]!.getAttribute('aria-current')).toBe('step');
    t.setCurrent(3);
    expect(t.element.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(t.items[3]!.getAttribute('aria-current')).toBe('step');
    t.destroy();
    expect(box.children).toHaveLength(0);
  });

  it('falls back to "Step n" without a title and follows the player', () => {
    const story = tinyStory();
    delete story.steps[0]!.title;
    const p = new StoryPlayer(fakeMap(), story, { reducedMotion: true, mode: 'manual' });
    const box = document.createElement('div');
    const t = renderStoryText(box, story, { player: p, headingLevel: 2 });
    expect(t.items[0]!.querySelector('h2')!.textContent).toBe('Step 1');
    p.goTo(2);
    expect(t.items[2]!.getAttribute('aria-current')).toBe('step');
    expect(t.items[0]!.hasAttribute('aria-current')).toBe(false);
    const btn = t.items[1]!.querySelector('button')!;
    expect(btn.getAttribute('aria-label')).toBe('Show on map: step 2, Two');
    btn.click();
    expect(p.index).toBe(1);
    p.destroy();
  });
});

describe('StoryControl', () => {
  const setup = () => {
    const p = new StoryPlayer(fakeMap(), tinyStory(), { reducedMotion: true, mode: 'manual' });
    const c = new StoryControl(p);
    const root = c.onAdd() as HTMLDivElement;
    document.body.append(root);
    return { p, c, root };
  };

  it('has a labeled group of labeled buttons and a polite live region', () => {
    const { root, c, p } = setup();
    expect(root.getAttribute('role')).toBe('group');
    expect(root.getAttribute('aria-label')).toBe('Story controls');
    const labels = [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['Previous step', 'Play story', 'Next step']);
    const live = root.querySelector('[aria-live="polite"]')!;
    expect(live).not.toBeNull();
    expect(root.querySelector('.maplibre-story-prev')!.getAttribute('aria-disabled')).toBe('true');
    p.next();
    expect(live.textContent).toBe('Step 2 of 3: Two');
    expect(root.querySelector('.maplibre-story-status')!.textContent).toBe('2 / 3');
    c.onRemove();
    expect(root.isConnected).toBe(false);
    p.destroy();
  });

  it('moves with the arrow keys and plays or pauses with Space', () => {
    const { root, p } = setup();
    const e = key(root, 'ArrowRight');
    expect(e.defaultPrevented).toBe(true);
    expect(p.index).toBe(1);
    key(root, 'ArrowRight');
    key(root, 'ArrowRight');
    expect(p.index).toBe(2);
    key(root, 'ArrowLeft');
    expect(p.index).toBe(1);
    key(root, ' ');
    expect(p.playing).toBe(true);
    expect(root.querySelector('.maplibre-story-play')!.getAttribute('aria-label')).toBe('Pause story');
    key(root, ' ');
    expect(p.playing).toBe(false);
    expect(key(root, 'a').defaultPrevented).toBe(false);
    p.destroy();
  });

  it('buttons work with the pointer, and an extra keyboard target takes the keys too', () => {
    const p = new StoryPlayer(fakeMap(), tinyStory(), { reducedMotion: true, mode: 'manual' });
    const column = document.createElement('div');
    const c = new StoryControl(p, { keyboardTarget: column, labels: { next: 'Forward' } });
    const root = c.onAdd({ getContainer: () => document.body });
    (root.querySelector('[aria-label="Forward"]') as HTMLButtonElement).click();
    expect(p.index).toBe(1);
    key(column, 'ArrowRight');
    expect(p.index).toBe(2);
    (root.querySelector('.maplibre-story-prev') as HTMLButtonElement).click();
    expect(p.index).toBe(1);
    c.onRemove();
    key(column, 'ArrowRight');
    expect(p.index).toBe(1);
    p.destroy();
  });

  it('does not double toggle when Space lands on a focused button', () => {
    const { root, p } = setup();
    const play = root.querySelector('.maplibre-story-play') as HTMLButtonElement;
    key(play, ' ');
    expect(p.playing).toBe(false);
    p.destroy();
    vi.restoreAllMocks();
  });
});
