// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The story as a video, in the page: the map on the whole screen, the step's text on the frame as the clip shows it
 * (the `x-overlay` zones, each in its time window), and a player bar: previous, play / pause, sound, next, a bar with
 * a mark at each step (drag or click to seek; the arrows move a step), the time, replay at the end, close.
 * A step with `"x-video": false` is passed over. A story's `x-audio` ({ src, credit }) plays with it, muted on request.
 * Space plays or pauses, the arrows change the step, Escape closes. Opened by the page's Video button.
 */
import type { StoryPlayer } from './player.js';
import { frameText, OVERLAY_CSS } from './frame-text.js';
import { stepStart, totalSeconds } from './timeline.js';
import type { Story } from './types.js';

/** The texts of the video view, for another language. */
export interface VideoLabels {
  /** The text of the page's button that opens the video. */
  open: string;
  /** The name of the close button. */
  close: string;
  /** The accessible name of the video region. */
  region: string;
  /** The accessible name of the group of controls. */
  controls: string;
  /** The name of the previous step button. */
  prev: string;
  /** The name of the next step button. */
  next: string;
  /** The name of the play / pause button while the video is stopped. */
  play: string;
  /** The name of the play / pause button while the video plays. */
  pause: string;
  /** The name of the sound button while the sound is on (pressing it turns the sound off). */
  mute: string;
  /** The name of the sound button while the sound is off. */
  unmute: string;
  /** The text of the button shown at the end to play the video again. */
  replay: string;
  /** The accessible name of the progress bar. */
  progress: string;
  /** The current step's position for the progress bar and the live region: receives the 1-based number and the step count. */
  step: (n: number, total: number) => string;
}

/** The English texts of the video view. */
export const VIDEO_EN: VideoLabels = {
  open: 'Play', close: 'Back to the story', region: 'The story as a video', controls: 'Video controls', prev: 'Previous step',
  next: 'Next step', play: 'Play', pause: 'Pause', mute: 'Sound off', unmute: 'Sound on', replay: 'Watch again', progress: 'Video progress',
  step: (n, t) => `Step ${n} of ${t}`,
};

const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const x = (st: unknown, k: string): unknown => (st as Record<string, unknown>)[k];

/** The video view made by `attachVideo`. */
export interface Video {
  /**
   * Shows the video and plays it from the first step it includes, with the map's padding set to 0 while it is open.
   * Does nothing when it is already open.
   */
  open(): void;
  /** Pauses and hides the video, puts the map's padding back, calls `onClose` and returns focus. Does nothing when it is closed. */
  close(): void;
  /** The video's root element. */
  readonly element: HTMLElement;
  /** Removes the video's listeners and its element; when it is open, first gives the page back what `open` took
   *  (the class on `<html>`, the map's padding, a playing player), without calling `onClose`. */
  destroy(): void
}

/**
 * Builds the video view of a story at the end of `container`, hidden until `open()`. `lang` picks the texts on the
 * frame, `L` gives the texts of the controls (`VIDEO_EN` in English), and `onClose` is called each time it closes.
 */
export function attachVideo(container: HTMLElement, story: Story, player: StoryPlayer, lang: string, L: VideoLabels, onClose?: () => void): Video {
  const doc = container.ownerDocument;
  const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e;
  };
  if (!doc.getElementById('msv-style')) {
    const css = h('style', { id: 'msv-style' }); css.textContent = OVERLAY_CSS; doc.head.append(css);
  }
  const n = story.steps.length, total = totalSeconds(story);
  const shown = story.steps.map((st) => x(st, 'x-video') !== false);
  const root = h('div', { class: 'msv', role: 'region', 'aria-label': L.region, hidden: '' });
  const overlay = h('div', { class: 'msr-overlay', 'aria-hidden': 'true' });
  const live = h('p', { class: 'msv-live', 'aria-live': 'polite' });
  const btn = (cls: string, label: string, text: string): HTMLButtonElement => { const b = h('button', { type: 'button', class: cls, 'aria-label': label, title: label }, text); return b; };
  const prev = btn('msv-prev', L.prev, '⏮'), toggle = btn('msv-toggle', L.play, '▶'), next = btn('msv-next', L.next, '⏭');
  const mute = btn('msv-mute', L.mute, '🔊'), close = btn('msv-close', L.close, '✕'), replay = h('button', { type: 'button', class: 'msv-replay', hidden: '' }, L.replay);
  const fill = h('span', { class: 'msv-fill' });
  const bar = h('div', { class: 'msv-progress', role: 'slider', tabindex: '0', 'aria-label': L.progress, 'aria-valuemin': '1', 'aria-valuemax': String(n) }, fill);
  story.steps.forEach((_, i) => { if (shown[i]) { const m = h('span', { class: 'msv-mark', 'data-step': String(i) }); m.style.left = `${(stepStart(story, i) / total) * 100}%`; bar.append(m); } });
  const time = h('span', { class: 'msv-time', 'aria-hidden': 'true' });
  const controls = h('div', { class: 'msv-controls', role: 'group', 'aria-label': L.controls }, replay, prev, toggle);
  const audioSrc = x(story, 'x-audio') as { src?: string; credit?: string } | undefined;
  const audio = audioSrc?.src ? h('audio', { src: audioSrc.src, preload: 'auto' }) : null;
  if (audio) controls.append(mute);
  controls.append(next, bar, time);
  if (audio && audioSrc?.credit) controls.append(h('span', { class: 'msv-credit' }, audioSrc.credit));
  controls.append(close);
  root.append(overlay, controls, live);
  container.append(root);

  const land = (): void => { const w = doc.defaultView!; root.classList.toggle('msr-land', w.innerWidth > w.innerHeight); root.classList.toggle('msr-port', w.innerWidth <= w.innerHeight); };
  let on = false, lastStep = -1;
  const paint = (): void => {
    if (!on) return;
    const t = player.time, ft = frameText(story, t, lang);
    overlay.innerHTML = ft.html; overlay.dataset.end = String(ft.end);
    fill.style.width = `${Math.min(100, (t / total) * 100)}%`;
    time.textContent = `${mmss(t)} / ${mmss(total)}`;
    bar.setAttribute('aria-valuenow', String(player.index + 1));
    bar.setAttribute('aria-valuetext', `${L.step(player.index + 1, n)}, ${mmss(t)}`);
    for (const m of bar.querySelectorAll<HTMLElement>('.msv-mark')) m.classList.toggle('is-current', Number(m.dataset.step) === player.index);
    const playing = player.playing;
    toggle.textContent = playing ? '⏸' : '▶'; toggle.setAttribute('aria-label', playing ? L.pause : L.play); toggle.title = playing ? L.pause : L.play;
    if (player.index !== lastStep) {
      lastStep = player.index;
      const info = player.stepInfo(player.index);
      live.textContent = `${L.step(player.index + 1, n)}: ${info.title ?? ''}. ${info.text ?? ''}`;
    }
  };
  // a step left out of the video is passed over while it plays
  const skip = (): void => {
    if (!on || shown[player.index]) return;
    let k = player.index; while (k < n && !shown[k]) k++;
    if (k < n) player.seek(stepStart(story, k)); else player.pause();
  };
  const sync = (): void => { if (!audio) return; if (Math.abs(audio.currentTime - player.time) > 0.3) audio.currentTime = player.time; };
  const offs = [
    player.on('progress', () => { skip(); paint(); }),
    player.on('step', () => { skip(); paint(); }),
    player.on('play', () => { replay.hidden = true; if (audio && on) { sync(); void audio.play().catch(() => {}); } paint(); }),
    player.on('pause', () => { audio?.pause(); paint(); }),
    player.on('end', () => { audio?.pause(); replay.hidden = false; paint(); }),
  ];
  const seekAt = (e: PointerEvent): void => {
    const r = bar.getBoundingClientRect(), share = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    player.seek(share * total); sync(); paint();
  };
  const go = (i: number): void => { let k = Math.max(0, Math.min(n - 1, i)); const d = i < player.index ? -1 : 1; while (k > 0 && k < n - 1 && !shown[k]) k += d; player.goTo(k); };
  prev.addEventListener('click', () => go(player.index - 1));
  next.addEventListener('click', () => go(player.index + 1));
  toggle.addEventListener('click', () => { if (player.playing) player.pause(); else player.play(); });
  replay.addEventListener('click', () => { player.seek(0); player.play(); });
  mute.addEventListener('click', () => { if (!audio) return; audio.muted = !audio.muted; mute.textContent = audio.muted ? '🔇' : '🔊'; mute.setAttribute('aria-label', audio.muted ? L.unmute : L.mute); mute.setAttribute('aria-pressed', String(audio.muted)); });
  close.addEventListener('click', () => api.close());
  bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); seekAt(e); });
  bar.addEventListener('pointermove', (e) => { if (bar.hasPointerCapture(e.pointerId)) seekAt(e); });
  bar.addEventListener('keydown', (e) => {
    const k = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
    if (k !== undefined) { e.preventDefault(); go(player.index + k); }
    if (e.key === 'Home') { e.preventDefault(); go(0); }
    if (e.key === 'End') { e.preventDefault(); go(n - 1); }
  });
  const onKey = (e: KeyboardEvent): void => {
    if (!on) return;
    const t = e.target as HTMLElement | null;
    // the page's own keys wait while the video is open
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.close(); return; }
    if (t?.closest?.('.msv-progress')) { e.stopPropagation(); return; }
    const onButton = !!t?.closest?.('button');
    if (e.key === ' ' && !onButton) { e.preventDefault(); e.stopPropagation(); toggle.click(); }
    else if (e.key === 'ArrowRight' && !onButton) { e.preventDefault(); e.stopPropagation(); go(player.index + 1); }
    else if (e.key === 'ArrowLeft' && !onButton) { e.preventDefault(); e.stopPropagation(); go(player.index - 1); }
    else if (e.key === ' ' || e.key.startsWith('Arrow')) e.stopPropagation();
  };
  doc.addEventListener('keydown', onKey, true);
  const onResize = (): void => land();
  doc.defaultView?.addEventListener('resize', onResize);

  let back: HTMLElement | null = null, pad: unknown = null;
  const shut = (): void => {
    on = false; player.pause(); audio?.pause();
    root.hidden = true; doc.documentElement.classList.remove('is-story-video');
    if (pad) (player.map as unknown as { setPadding?: (p: unknown) => void }).setPadding?.(pad);
  };
  const api: Video = {
    element: root,
    open() {
      if (on) return;
      on = true; back = doc.activeElement as HTMLElement | null;
      // the clip's cameras fill the whole screen: the room kept for the page's panel is given back while it plays
      const m = player.map as unknown as { getPadding?: () => unknown; setPadding?: (p: unknown) => void };
      pad = m.getPadding?.() ?? null; m.setPadding?.({ top: 0, bottom: 0, left: 0, right: 0 });
      land(); root.hidden = false; doc.documentElement.classList.add('is-story-video');
      replay.hidden = true; lastStep = -1;
      let k = 0; while (k < n - 1 && !shown[k]) k++;
      player.seek(stepStart(story, k)); paint(); player.play();
      toggle.focus();
    },
    close() {
      if (!on) return;
      shut();
      onClose?.(); back?.focus?.();
    },
    destroy() {
      if (on) shut(); // open: the page gets its class, padding and paused player back, without the close callback
      for (const off of offs) off(); doc.removeEventListener('keydown', onKey, true); doc.defaultView?.removeEventListener('resize', onResize); root.remove();
    },
  };
  return api;
}
