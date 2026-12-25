// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The story page layout (layout/): its files reach only the package itself and each other, carry their license, and
// its shared settings decide the steps and the card panels a reader sees.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHOWN_RULE, panelShown, shownSteps } from '../layout/story-settings.js';

const dir = join(import.meta.dirname, '..', 'layout');
const files = readdirSync(dir);

describe('the story page layout', () => {
  it('ships its page, legend, settings and look, each with its types', () => {
    for (const f of ['story-page.js', 'legend.js', 'story-settings.js', 'story.css']) expect(files).toContain(f);
    for (const f of files.filter((x) => x.endsWith('.js'))) expect(files, f).toContain(f.replace(/\.js$/, '.d.ts'));
  });
  it('imports only the package itself and its own files, never a host', () => {
    for (const f of files.filter((x) => x.endsWith('.js'))) {
      const code = readFileSync(join(dir, f), 'utf8');
      for (const m of code.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
        expect(m[1] === '@orizont3d/maplibre-story' || /^\.\/[\w-]+\.js$/.test(m[1]!), `${f} imports ${m[1]}`).toBe(true);
      }
      expect(code).not.toMatch(new RegExp('/' + 'home' + '/'));
    }
  });
  it('every file says its license (MIT) first', () => {
    // REUSE-IgnoreStart
    for (const f of files) expect(readFileSync(join(dir, f), 'utf8').split('\n').slice(0, 3).join('\n'), f).toMatch(/SPDX-License-Identifier: MIT/);
    // REUSE-IgnoreEnd
  });
  it('a reader sees the steps the Video plays, and a step\'s panels as the Video showed them', () => {
    expect(SHOWN_RULE).toMatch(/\S/);
    const steps = [{ title: { en: 'A' } }, { title: { en: 'B' }, clip: false }, { title: { en: 'C' } }];
    expect(shownSteps('any-story', steps, { shown: {} })).toEqual([0, 2]);
    expect(shownSteps('any-story', steps, { all: true, shown: {} })).toEqual([0, 1, 2]);
    const panels = { 's': [{ step: 'A', panel: 'featureCard', video: 'no' as const, date: '2026-12-25' }] };
    expect(panelShown('s', { title: { en: 'A' }, featureCard: {} }, 'featureCard', { shown: {}, panels })).toBe(false);
    expect(panelShown('s', { title: { en: 'A' }, featureCard: {} }, 'featureCard', { all: true, shown: {}, panels })).toBe(true);
    expect(panelShown('s', { title: { en: 'C' }, featureCard: {} }, 'featureCard', { shown: {}, panels })).toBe(true);
  });
});
