// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * A full-page story: the map fills the window, and a panel on the left holds the head (title, a line of dots, the
 * play controls) and one card per step that scrolls with the story. Under 600 px the panel becomes a sheet at the
 * bottom. Scrolling the cards, or the wheel over the map, moves the story; the keyboard works anywhere on the page
 * (arrows change the step, Space plays or pauses). Style it with `@orizont3d/maplibre-story/page.css`.
 *
 * Each card shows the step number, the title, the step's `x-overlay` zones in big type (a `count` motion's final
 * number in place of `{n}`), the text (paragraphs split on blank lines) and the zone of kind `source` in small type.
 */
import { reducedMotionSetting, type StoryPlayer, type StepEvent } from './player.js';
import { formatCount } from './motion.js';
import { resolveText } from './text.js';
import { attachVideo, VIDEO_EN, type VideoLabels } from './video.js';
import type { LayerState, Story, Text } from './types.js';

/** The texts of the page, for another language. */
export interface StoryPageLabels {
  /** The line above the title when there is no `kicker`, and the panel's name when the story has no title. Default "Map story". */
  story: string;
  /** The text of the back link. */
  back: string;
  /** The accessible name of the list of cards. */
  cards: string;
  /** The scroll hint, hidden once the reader scrolls the cards. */
  hint: string;
  /** The keyboard help, for screen readers only. */
  keys: string;
  /** The text of the `madeWith` link. */
  made: string;
  /** The name of the previous step button. */
  prev: string;
  /** The name of the next step button. */
  next: string;
  /** The play button's text while the story is stopped. */
  play: string;
  /** The play button's text while the story plays. */
  pause: string;
  /** The name of the sheet's grip while the sheet is short (pressing it makes the sheet taller). */
  taller: string;
  /** The name of the sheet's grip while the sheet is tall. */
  shorter: string;
  /** The number on each card: receives the 1-based number and the step count. */
  step: (n: number, total: number) => string;
  /** The accessible name of a step's dot: receives the 1-based number, the step count and the title. */
  dot: (n: number, total: number, title: string) => string;
  /** The button that skips the steps listed in the story's `x-intro`, to the first step after them. */
  skip: (title: string) => string;
  /** The name of a group of `x-choices` buttons, for screen readers. */
  choices: string;
}

/** Options of `renderStoryPage`, and of `mountStory`. */
export interface StoryPageOptions {
  /** Preferred language. Defaults to the player's. */
  lang?: string;
  /** Link back (the arrow at the top). Leave out for no link. */
  backHref?: string;
  /** A short line above the title, in place of the "Map story" label. */
  kicker?: string;
  /** More of the page's own head, after the title (links, a search form). */
  head?: Node[];
  /** The previous / play / next buttons and the step count. Defaults to true; false keeps only the dots, except in the
   *  `caption` layout, which always has them. */
  controls?: boolean;
  /** Where "Made with Map Stories" points; null for no line. Defaults to the project's repository. */
  madeWith?: string | null;
  /** Where the story sits: 'panel' (a column on the left, the default), 'overlay' (cards centered over the map),
   *  'split' (text on the left, the map beside it, nothing over the map) or 'caption' (one card at the bottom with
   *  the play controls, the steps on a timer). Under 600 px every layout is a sheet at the bottom. */
  layout?: StoryLayout;
  /** The mouse wheel over the map: 'zoom' (the default) zooms the map around its center, so the place the story
   *  shows stays in view; 'story' scrolls the story instead. Over the panel the wheel always scrolls the story. */
  wheel?: 'zoom' | 'story';
  /** Keeps the current step in the address (#step-3), so a refresh or a shared link opens at that step. Defaults to true. */
  remember?: boolean;
  /** A Video button that plays the story as its clip (the map on the whole screen, the text on the frame, a player
   *  bar with the steps marked). Defaults to true. */
  video?: boolean;
  /** The Video button hands the video to the page (a scene engine that plays the story's own clip): called with the
   *  current step instead of the built-in video. */
  onVideo?: (index: number) => void;
  /** Texts of the video mode, for another language. */
  videoLabels?: Partial<VideoLabels>;
  /** Texts for another language. */
  labels?: Partial<StoryPageLabels>;
  /** The list's scroll top that brings a card to the middle, for a page that maps the scroll itself (for example, the
   * scroll held on a step while it plays its animation). Read at each move; undefined falls back to the card's place. */
  scrollTarget?: (card: HTMLElement) => number | undefined;
}

/** Where the story sits on the page; see `StoryPageOptions.layout`. */
export type StoryLayout = 'panel' | 'overlay' | 'split' | 'caption';

/** The page made by `renderStoryPage`. */
export interface StoryPage {
  /** The panel, an `<aside>`. */
  element: HTMLElement;
  /** The step cards, in order. */
  cards: HTMLElement[];
  /** Removes the panel and the video view, stops the page's observers and its keyboard, wheel, resize, `story-toggle`
   *  and player listeners, and gives the map back its wheel zoom when `wheel: 'story'` took it. */
  destroy(): void;
}

const EN: StoryPageLabels = {
  story: 'Map story', back: 'Stories', cards: 'Story steps', hint: 'Scroll for the next step',
  keys: 'Arrows change the step, Space starts or pauses the tour.', made: 'Made with Map Stories',
  prev: 'Previous step', next: 'Next step', play: 'Tour', pause: 'Pause', taller: 'Show more of the story', shorter: 'Show less of the story',
  step: (n, t) => `Step ${n} of ${t}`, dot: (n, t, title) => `${n} of ${t}: ${title}`,
  skip: (title) => `Skip intro, go to ${title}`, choices: 'Show on the map',
};
/** A choice in a step's card (`x-choices`): a button that sets some layers, for that step only. */
interface Choice { label?: Text; layers?: Record<string, LayerState>; default?: boolean }
/** A link in a step's card (`x-actions`), drawn as a button (`kind: 'button'`) or a link. */
interface Action { label?: Text; href?: string; kind?: 'button' | 'link' }

const ICON = {
  back: 'M19 12H5M11 6l-6 6 6 6', prev: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', play: 'M8 5v14l11-7z', tour: 'M7 5l5 5 5-5M7 13l5 5 5-5', pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
};
const svg = (d: string, fill = false): string =>
  `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const pad = (n: number): string => String(n).padStart(2, '0');

interface Zone { text?: Text; kind?: string }
interface Count { type?: string; zone?: number; to?: number; locale?: string }

/**
 * Lays out a full-page story for `player` at the end of `container`: the panel with its head and one card per step,
 * the keyboard and wheel handling, and the video view unless `video` is false or `onVideo` is given.
 */
export function renderStoryPage(container: HTMLElement, story: Story, player: StoryPlayer, options: StoryPageOptions = {}): StoryPage {
  const doc = container.ownerDocument, win = doc.defaultView ?? window;
  const L: StoryPageLabels = { ...EN, ...options.labels };
  const lang = options.lang ?? player.lang[0];
  const txt = (x: Text | undefined): string => resolveText(x, lang ?? [], story) ?? '';
  const steps = story.steps, n = steps.length;
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');
  const narrowQ = win.matchMedia('(max-width: 599px)');
  const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: Array<Node | string | null>): HTMLElementTagNameMap[K] => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids.filter((k): k is Node | string => k != null));
    return e;
  };

  const layout: StoryLayout = options.layout ?? 'panel';
  const aside = h('aside', { class: `maplibre-story-page play-story layout-${layout}`, 'aria-label': txt(story.title) || L.story });
  const grip = h('button', { type: 'button', class: 'play-grip', 'aria-expanded': 'false', 'aria-label': L.taller }, h('span'));
  const head = h('header', { class: 'play-head' }, grip);
  if (options.backHref) { const a = h('a', { class: 'play-back', href: options.backHref }); a.innerHTML = `${svg(ICON.back)}<span></span>`; a.lastElementChild!.textContent = L.back; head.append(a); }
  head.append(options.kicker ? h('p', { class: 'play-kicker' }, options.kicker) : h('span', { class: 'eyebrow' }, L.story), h('h1', {}, txt(story.title)));
  if (options.head) head.append(...options.head);

  const choose = (i: number): void => player.goTo(Math.max(0, Math.min(n - 1, i)));
  const dots = h('ol', { class: 'play-dots' });
  const dotBtns = steps.map((st, i) => {
    // the step's name shows at once on hover and on keyboard focus (data-tip, drawn by page.css), not after the browser's delay
    const b = h('button', { type: 'button', 'aria-label': L.dot(i + 1, n, txt(st.title)), 'data-tip': `${i + 1}. ${txt(st.title)}` });
    b.addEventListener('click', () => choose(i));
    dots.append(h('li', {}, b));
    return b;
  });
  head.append(dots);
  const icon = (cls: string, label: string, d: string): HTMLButtonElement => { const b = h('button', { type: 'button', class: cls, 'aria-label': label, title: label }); b.innerHTML = svg(d); return b; };
  const prev = icon('icon-button', L.prev, ICON.prev), next = icon('icon-button', L.next, ICON.next);
  const toggle = h('button', { type: 'button', class: 'play-toggle', 'aria-pressed': 'false' });
  const count = h('span', { class: 'play-count', 'aria-live': 'polite' });
  prev.addEventListener('click', () => choose(player.index - 1));
  next.addEventListener('click', () => choose(player.index + 1));
  toggle.addEventListener('click', () => flip());
  if (options.controls !== false || layout === 'caption') head.append(h('div', { class: 'play-controls' }, prev, toggle, next, count));
  head.append(h('p', { class: 'visually-hidden' }, L.keys));
  const made = options.madeWith === undefined ? 'https://github.com/orizont3d/maplibre-story' : options.madeWith;
  if (made) head.append(h('p', { class: 'play-made' }, h('a', { href: made }, L.made)));

  // x-choices: buttons in a card that set some layers on that step (the reader's own view); reset when the step is reached again
  const choiceSets: { i: number; btns: HTMLButtonElement[]; items: Choice[] }[] = [];
  let pending: { i: number; c: Choice } | null = null;
  const press = (set: { btns: HTMLButtonElement[]; items: Choice[] }, k: number): void => set.btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === k)));
  function choiceGroup(i: number, items: Choice[]): HTMLElement | null {
    if (!items.length) return null;
    const set = { i, items, btns: [] as HTMLButtonElement[] };
    const g = h('div', { class: 'play-choices', role: 'group', 'aria-label': L.choices });
    items.forEach((c, k) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(!!c.default) }, txt(c.label));
      b.addEventListener('click', () => {
        press(set, k);
        if (player.index === i) player.setLayers(c.layers ?? {});
        else { pending = { i, c }; choose(i); }
      });
      set.btns.push(b); g.append(b);
    });
    choiceSets.push(set);
    return g;
  }
  // x-actions: links at the end of a card (to another page, another story)
  function actionList(items: Action[]): HTMLElement | null {
    const ok = items.filter((a) => a.href && txt(a.label));
    if (!ok.length) return null;
    return h('p', { class: 'play-actions' }, ...ok.map((a) => h('a', { href: a.href!, class: a.kind === 'button' ? 'play-action is-button' : 'play-action' }, txt(a.label))));
  }

  const list = h('div', { class: 'play-list', tabindex: '0', role: 'region', 'aria-label': L.cards });
  list.append(h('div', { class: 'play-pad', 'aria-hidden': 'true' }));
  const cards = steps.map((st, i) => {
    const x = st as unknown as Record<string, unknown>;
    const zones = (x['x-overlay'] as Zone[] | undefined) ?? [];
    const counts = ((x['x-motion'] as Count[] | undefined) ?? []).filter((m) => m.type === 'count');
    const fill = (s: string, z: number): string => { const c = counts.find((m) => (m.zone ?? 0) === z); return c && c.to !== undefined ? s.replace('{n}', formatCount(c.to, c.locale, lang)) : s; };
    // the zones as one sentence: a zone that repeats the title is left out; a zone that starts with a capital starts a new sentence
    const title = txt(st.title);
    const parts = zones.map((z, k) => ({ z, k })).filter(({ z }) => z.kind !== 'source').map(({ z, k }) => fill(txt(z.text), k)).filter((t) => t && t !== title);
    const big = parts.reduce((a, t) => (!a ? t : /^\p{Lu}/u.test(t) && !/[.!?:]$/.test(a) ? `${a}. ${t}` : `${a} ${t}`), '');
    const src = zones.filter((z) => z.kind === 'source').map((z) => txt(z.text)).join(' · ');
    const card = h('section', { class: 'play-card', id: `step-${i + 1}`, 'data-step': String(i) },
      h('div', { class: 'play-card-inner' },
        h('span', { class: 'step-no' }, L.step(i + 1, n)),
        h('h2', {}, txt(st.title) || String(i + 1)),
        big ? h('p', { class: 'play-big' }, big) : null,
        choiceGroup(i, (x['x-choices'] as Choice[] | undefined) ?? []),
        ...txt(st.text).split(/\n{2,}/).filter(Boolean).map((p) => h('p', {}, p)),
        actionList((x['x-actions'] as Action[] | undefined) ?? []),
        src ? h('p', { class: 'play-source' }, src) : null));
    list.append(card);
    return card;
  });
  list.append(h('div', { class: 'play-pad', 'aria-hidden': 'true' }));
  const hint = h('p', { class: 'play-hint', 'aria-hidden': 'true' }, L.hint);
  aside.append(head, list, hint);
  container.append(aside);

  // the panel's shape: a column on the left, or a sheet at the bottom on a narrow window
  let tall = false;
  const shape = (): void => {
    aside.classList.toggle('is-sheet', narrowQ.matches);
    aside.classList.toggle('is-tall', narrowQ.matches && tall);
    aside.classList.toggle('is-compact', narrowQ.matches && !tall);
    grip.setAttribute('aria-expanded', String(tall));
    grip.setAttribute('aria-label', tall ? L.shorter : L.taller);
  };
  grip.addEventListener('click', () => { tall = !tall; shape(); });
  narrowQ.addEventListener('change', shape);
  shape();

  // one step: the dots, the count, the cards; the list brings the step's card to its middle (ours: the observer ignores it)
  let ours = 0;
  const now = (): number => win.performance.now();
  // a card in the middle of the list; a page that maps the scroll itself (holds on long steps) gives the scroll top for
  // a card with `scrollTarget`
  const center = (c: HTMLElement): number => options.scrollTarget?.(c) ?? c.offsetTop - (list.clientHeight - c.clientHeight) / 2;
  const mark = (i: number): void => {
    dotBtns.forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'current' : ''; if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    cards.forEach((c, k) => { c.classList.toggle('is-active', k === i); if (k === i) c.setAttribute('aria-current', 'step'); else c.removeAttribute('aria-current'); });
    count.textContent = `${pad(i + 1)} / ${pad(n)}`;
    prev.disabled = i === 0; next.disabled = i === n - 1;
  };
  const scrollTo = (i: number): void => {
    ours = now() + (reduce.matches ? 80 : 900);
    list.scrollTo({ top: center(cards[i]!), behavior: reduce.matches ? 'auto' : 'smooth' });
  };
  // the Play button shows the reader's choice, not the player's state: a jump to a step also runs the player for its
  // flight, and that does not flip the button; the story ending, or a jump while it plays, sets it back to Play
  let reading = false;
  const playing = (): void => {
    toggle.classList.toggle('is-playing', reading);
    toggle.setAttribute('aria-pressed', String(reading));
    toggle.innerHTML = `${reading ? svg(ICON.pause, true) : svg(ICON.tour)}<span></span>`;
    toggle.lastElementChild!.textContent = reading ? L.pause : L.play;
    // for a Play button of the page's own (with controls: false): 'story-reading' on the container, { detail: { reading } }
    container.dispatchEvent(new CustomEvent('story-reading', { detail: { reading } }));
  };
  function flip(): void {
    reading = !reading;
    if (reading) player.play(); else player.pause();
    playing();
  }
  // a Play button of the page's own (with controls: false) sends 'story-toggle' to the container
  const onToggle = (): void => flip();
  container.addEventListener('story-toggle', onToggle);
  const stopped = (): void => { if (reading && !player.playing) { reading = false; playing(); } };
  // the step in the address: replaced, not pushed, so the back button leaves the page and does not walk the steps
  const remember = options.remember !== false;
  const keep = (i: number): void => {
    if (!remember) return;
    const url = new URL(win.location.href); url.hash = `step-${i + 1}`;
    win.history.replaceState(win.history.state, '', url);
  };
  // a step's choices start from their default each time its layers are set; a choice made from another step is applied on arrival
  const onLayers = (i: number): void => {
    for (const set of choiceSets) if (set.i === i) press(set, set.items.findIndex((c) => c.default));
    if (pending && pending.i === i) { const c = pending.c; pending = null; const set = choiceSets.find((x) => x.i === i); if (set) press(set, set.items.indexOf(c)); player.setLayers(c.layers ?? {}); }
  };
  // x-intro: { steps: [1, 2, ...] }, numbered from 1: steps that a reader may skip; the button shows on them only
  const intro = (((story as unknown as Record<string, unknown>)['x-intro'] as { steps?: unknown[] } | undefined)?.steps ?? [])
    .map(Number).filter((k) => Number.isInteger(k) && k >= 1 && k <= n);
  const after = intro.length ? Math.max(...intro) : 0;
  const skip = after > 0 && after < n ? h('button', { type: 'button', class: 'play-skip' }, L.skip(txt(steps[after]!.title) || String(after + 1))) : null;
  if (skip) { skip.addEventListener('click', () => choose(after)); dots.after(skip); }
  // the Play button: the story as its clip (a video), over the page; closing it comes back to the step it was on
  const video = options.video !== false && !options.onVideo ? attachVideo(container, story, player, lang ?? 'en', { ...VIDEO_EN, ...options.videoLabels }, () => { mark(player.index); scrollTo(player.index); }) : null;
  if (video || (options.video !== false && options.onVideo)) {
    const vb = h('button', { type: 'button', class: 'play-video' });
    vb.innerHTML = `${svg(ICON.play, true)}<span></span>`;
    vb.lastElementChild!.textContent = ({ ...VIDEO_EN, ...options.videoLabels }).open;
    vb.addEventListener('click', () => (options.onVideo ? options.onVideo(player.index) : video!.open()));
    // next to play, pause and the arrows when the page has them; else under the steps
    if (next.isConnected) next.after(vb); else (skip ?? dots).after(vb);
  }
  const skipFor = (i: number): void => { if (skip) skip.hidden = !intro.includes(i + 1); };
  const unsubs = [
    player.on('step', (e: StepEvent) => { mark(e.index); scrollTo(e.index); keep(e.index); skipFor(e.index); }),
    player.on('layers', (e: { index: number }) => onLayers(e.index)),
    player.on('pause', stopped),
    player.on('end', stopped),
  ];

  // only a scroll by hand moves the story (wheel, touch, keys, the scrollbar), never a layout change: the card that
  // reaches the middle of the list becomes the step, and the story pauses
  let hand = 0;
  const byHand = (): void => { hand = now() + 1500; };
  for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown']) list.addEventListener(ev, byHand, { passive: true });
  const io = new IntersectionObserver((entries) => {
    if (now() < ours || now() > hand) return;
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const i = Number((en.target as HTMLElement).dataset.step);
      if (i !== player.index) { if (player.playing) player.pause(); player.goTo(i); }
    }
  }, { root: list, rootMargin: '-45% 0px -45% 0px', threshold: 0 });
  cards.forEach((c) => io.observe(c));
  list.addEventListener('scroll', () => { if (now() >= ours) hint.hidden = true; }, { passive: true });

  // the wheel over the map: zoom around the center (the default), or scroll the story (wheel: 'story')
  const mapEl = player.map.getContainer();
  const split = (): void => {
    mapEl.classList.toggle('maplibre-story-split-map', layout === 'split' && !narrowQ.matches);
    (player.map as unknown as { resize?(): void }).resize?.();
  };
  if (layout === 'split') { narrowQ.addEventListener('change', split); split(); }
  const zoom = (player.map as unknown as { scrollZoom?: { disable(): void; enable(o?: { around: 'center' }): void; isEnabled?(): boolean } }).scrollZoom;
  const toStory = options.wheel === 'story';
  const onWheel = (e: WheelEvent): void => { if (e.ctrlKey) return; e.preventDefault(); byHand(); list.scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 32 : 1), behavior: 'auto' }); };
  // the map's own wheel zoom, as it was, is given back on destroy
  const zoomWas = zoom?.isEnabled?.() ?? true;
  if (toStory) { zoom?.disable(); mapEl.addEventListener('wheel', onWheel, { passive: false }); }
  else zoom?.enable({ around: 'center' });

  // the keyboard anywhere but in a form field: arrows change the step, Space plays or pauses
  const onKey = (e: KeyboardEvent): void => {
    const t = e.target as Element | null;
    if (t?.closest?.('input, textarea, select, [contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' || (e.key === 'ArrowDown' && t === list)) { e.preventDefault(); choose(player.index + 1); }
    else if (e.key === 'ArrowLeft' || (e.key === 'ArrowUp' && t === list)) { e.preventDefault(); choose(player.index - 1); }
    else if (e.key === ' ' && !t?.closest?.('button, a')) { e.preventDefault(); flip(); }
  };
  doc.addEventListener('keydown', onKey);

  // a refresh or a link with #step-N opens at that step, without the flight from the first one
  const asked = remember ? /^#step-(\d+)$/.exec(win.location.hash) : null;
  if (asked) {
    const i = Math.min(n, Math.max(1, Number(asked[1]))) - 1;
    if (i !== player.index) { const rm = reducedMotionSetting(player); player.reducedMotion = true; player.goTo(i); player.reducedMotion = rm; }
  }
  mark(player.index); playing(); skipFor(player.index); onLayers(player.index);
  win.requestAnimationFrame(() => { ours = now() + 200; list.scrollTop = center(cards[player.index]!); });
  // The map's own attribution folds into its (i) button on a story page, so a long list of sources never covers the
  // panel, the hints or the scale; a click opens it.
  const fold = (): boolean => {
    const a = player.map.getContainer().querySelector('.maplibregl-ctrl-attrib');
    if (!a) return false;
    a.classList.add('maplibregl-compact');
    a.classList.remove('maplibregl-compact-show');
    return true;
  };
  let watch: MutationObserver | null = null;
  if (!fold() && typeof MutationObserver === 'function') {
    watch = new MutationObserver(() => { if (fold()) { watch?.disconnect(); watch = null; } });
    watch.observe(player.map.getContainer(), { childList: true, subtree: true });
  }
  // MapLibre unfolds it again on a wide resize; fold it back after its own handler
  let refold: ReturnType<typeof setTimeout> | undefined;
  const onResize = (): void => { refold = setTimeout(fold, 0); };
  win.addEventListener('resize', onResize);
  return {
    element: aside, cards,
    destroy() {
      video?.destroy();
      io.disconnect(); doc.removeEventListener('keydown', onKey); if (toStory) mapEl.removeEventListener('wheel', onWheel);
      narrowQ.removeEventListener('change', shape); narrowQ.removeEventListener('change', split); mapEl.classList.remove('maplibre-story-split-map'); unsubs.forEach((u) => u()); aside.remove();
      container.removeEventListener('story-toggle', onToggle); win.removeEventListener('resize', onResize); clearTimeout(refold);
      watch?.disconnect(); watch = null;
      if (toStory && zoomWas) zoom?.enable();
    },
  };
}
