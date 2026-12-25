// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderStoryPage, StoryPlayer, type Story } from '../src/index.js';
import { frameText } from '../src/frame-text.js';
import { fakeMap, tinyStory } from './helpers.js';

// jsdom has no Element.scrollTo; the page scrolls its list to the current card
beforeEach(() => { Object.defineProperty(Element.prototype, 'scrollTo', { value: () => {}, configurable: true, writable: true }); });
afterEach(() => {
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
  history.replaceState(null, '', '#');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A stand in for `prefers-reduced-motion: reduce` (`set` changes it and tells the listeners); other queries never match. */
function systemMotion(reduce: boolean) {
  const listeners = new Set<() => void>();
  const mq = {
    matches: reduce,
    addEventListener: (_: string, l: () => void) => { listeners.add(l); },
    removeEventListener: (_: string, l: () => void) => { listeners.delete(l); },
  };
  const other = { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
  const matchMedia = vi.fn((q: string) => (q.includes('prefers-reduced-motion') ? mq : other));
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { value: matchMedia, configurable: true, writable: true });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  return { set(on: boolean) { mq.matches = on; for (const l of [...listeners]) l(); } };
}

describe('renderStoryPage', () => {
  it("a #step-N link opens at that step and keeps the player's reduced motion setting", () => {
    const system = systemMotion(false);
    history.replaceState(null, '', '#step-3');
    const auto = new StoryPlayer(fakeMap(), tinyStory());
    const page = renderStoryPage(document.body, auto.story, auto, { video: false });
    expect(auto.index).toBe(2);
    expect(auto.reducedMotion).toBe(false);
    system.set(true);
    expect(auto.reducedMotion).toBe(true);
    page.destroy(); auto.destroy();

    const fixed = new StoryPlayer(fakeMap(), tinyStory(), { reducedMotion: false });
    const page2 = renderStoryPage(document.body, fixed.story, fixed, { video: false });
    expect(fixed.index).toBe(2);
    expect(fixed.reducedMotion).toBe(false);
    page2.destroy(); fixed.destroy();
  });

  it('destroy() takes back what the page set up: its window, document and container listeners, the observer, the wheel', () => {
    systemMotion(false);
    const live = new Map<string, number>();
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
    const host = document.createElement('div');
    document.body.append(host);
    const watched = new Set<EventTarget>([window, document, host]);
    vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (this: EventTarget, type, l, o) {
      if (watched.has(this)) live.set(type, (live.get(type) ?? 0) + 1);
      return add.call(this, type, l, o);
    });
    vi.spyOn(EventTarget.prototype, 'removeEventListener').mockImplementation(function (this: EventTarget, type, l, o) {
      if (watched.has(this)) live.set(type, (live.get(type) ?? 0) - 1);
      return remove.call(this, type, l, o);
    });
    // the window's own methods (jsdom's window does not reach them through EventTarget.prototype)
    const wAdd = window.addEventListener.bind(window), wRemove = window.removeEventListener.bind(window);
    vi.spyOn(window, 'addEventListener').mockImplementation((type: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => { live.set(`window ${type}`, (live.get(`window ${type}`) ?? 0) + 1); wAdd(type, l, o); });
    vi.spyOn(window, 'removeEventListener').mockImplementation((type: string, l: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => { live.set(`window ${type}`, (live.get(`window ${type}`) ?? 0) - 1); wRemove(type, l, o); });
    let observing = 0;
    vi.stubGlobal('MutationObserver', class { observe() { observing++; } disconnect() { observing--; } takeRecords() { return []; } });
    const map = fakeMap();
    const zoom = { on: true, isEnabled() { return this.on; }, enable() { this.on = true; }, disable() { this.on = false; } };
    const player = new StoryPlayer(Object.assign(map, { scrollZoom: zoom }), tinyStory());
    const page = renderStoryPage(host, player.story, player, { video: false, wheel: 'story' });
    expect([...live.values()].some((n) => n > 0)).toBe(true);
    expect(observing).toBe(1);
    expect(zoom.on).toBe(false);
    page.destroy();
    expect(Object.fromEntries([...live].filter(([, n]) => n !== 0))).toEqual({});
    expect(observing).toBe(0);
    expect(zoom.on).toBe(true);
    player.destroy(); host.remove();
  });

  it('a count reads the same on the card and in the video: the motion\'s locale, else the page language', () => {
    systemMotion(false);
    const story = (locale?: string): Story => ({ version: 1, title: 'Count', steps: [{ camera: { center: [0, 0], zoom: 2 }, duration: 4, title: 'Trees',
      'x-overlay': [{ kind: 'headline', text: '{n} trees' }], 'x-motion': [{ type: 'count', zone: 0, from: 0, to: 12345, start: 0, end: 1, ...(locale ? { locale } : {}) }] } as never] });
    for (const [lang, locale, expected] of [['fr', undefined, new Intl.NumberFormat('fr').format(12345)], ['en', 'de-DE', '12.345'], ['ro', undefined, new Intl.NumberFormat('ro').format(12345)]] as const) {
      const s = story(locale), player = new StoryPlayer(fakeMap(), s, { lang });
      const page = renderStoryPage(document.body, s, player, { video: false, lang });
      expect(page.cards[0]!.textContent).toContain(`${expected} trees`);
      expect(frameText(s, 3.9, lang).html).toContain(`${expected} trees`);
      page.destroy(); player.destroy();
    }
  });
});
