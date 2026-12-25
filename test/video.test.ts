// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The video view without WebGL: a fake map, the real player, jsdom for the DOM.
import { afterEach, describe, expect, it } from 'vitest';
import { attachVideo, StoryPlayer, VIDEO_EN } from '../src/index.js';
import { fakeMap, tinyStory } from './helpers.js';

const padded = () => {
  let padding: unknown = { top: 0, bottom: 0, left: 320, right: 0 };
  return Object.assign(fakeMap(), { getPadding: () => padding, setPadding: (p: unknown) => { padding = p; } });
};
afterEach(() => { document.body.innerHTML = ''; document.documentElement.className = ''; });

describe('attachVideo', () => {
  it('starts hidden; open shows it full screen from the first step, playing, with named controls; close gives it all back', () => {
    const map = padded(), player = new StoryPlayer(map, tinyStory(), { reducedMotion: true });
    let closed = 0;
    const video = attachVideo(document.body, player.story, player, 'en', VIDEO_EN, () => { closed++; });
    expect(video.element.hidden).toBe(true);
    expect(video.element.getAttribute('aria-label')).toBe(VIDEO_EN.region);
    player.goTo(2);
    video.open();
    expect(video.element.hidden).toBe(false);
    expect(document.documentElement.classList.contains('is-story-video')).toBe(true);
    expect(map.getPadding()).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
    expect(player.index).toBe(0);
    expect(player.playing).toBe(true);
    const names = [...video.element.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')).filter(Boolean);
    expect(names).toEqual(expect.arrayContaining([VIDEO_EN.prev, VIDEO_EN.next, VIDEO_EN.close]));
    expect(video.element.querySelector('[role="slider"]')!.getAttribute('aria-valuemax')).toBe('3');
    video.close();
    expect(video.element.hidden).toBe(true);
    expect(document.documentElement.classList.contains('is-story-video')).toBe(false);
    expect(map.getPadding()).toEqual({ top: 0, bottom: 0, left: 320, right: 0 });
    expect(player.playing).toBe(false);
    expect(closed).toBe(1);
    video.destroy(); player.destroy();
  });

  it('Escape closes it, and the page keys wait while it is open', () => {
    const player = new StoryPlayer(padded(), tinyStory(), { reducedMotion: true });
    const video = attachVideo(document.body, player.story, player, 'en', VIDEO_EN);
    let pageKeys = 0;
    const onPage = () => { pageKeys++; };
    document.addEventListener('keydown', onPage);
    video.open();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(pageKeys).toBe(0);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(video.element.hidden).toBe(true);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(pageKeys).toBe(1);
    document.removeEventListener('keydown', onPage);
    video.destroy(); player.destroy();
  });

  it('destroy() while it is open gives the page back: no class left on <html>, the padding as it was, the player paused', () => {
    const map = padded(), player = new StoryPlayer(map, tinyStory(), { reducedMotion: true });
    const video = attachVideo(document.body, player.story, player, 'en', VIDEO_EN);
    video.open();
    video.destroy();
    expect(document.documentElement.classList.contains('is-story-video')).toBe(false);
    expect(map.getPadding()).toEqual({ top: 0, bottom: 0, left: 320, right: 0 });
    expect(player.playing).toBe(false);
    expect(video.element.isConnected).toBe(false);
    player.destroy();
  });
});
