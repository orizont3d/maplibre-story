// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// "Layers and legend" draws each entry as the map draws it: a line with a line (its color, width and dash), a point
// with a dot, an area with a square; from the entry's own kind, a key's shape, or its layers' type.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildLegend } from '../layout/legend.js';

beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: true })); });

const player = () => ({ index: 0, on: () => {} });
const place = {
  layers: {
    roads: [{ id: 'roads::lines', type: 'line', paint: { 'line-width': 4, 'line-dasharray': [2, 1] } }],
    pois: [{ id: 'pois::dots', type: 'circle', paint: { 'circle-color': '#e5484d' } }],
    parks: [{ id: 'parks::fill', type: 'fill' }],
  },
  legends: {
    roads: [{ label: { en: 'Road' }, color: '#123456', layers: ['lines'] }],
    pois: [{ label: { en: 'Shop' }, color: '#e5484d', layers: ['dots'] }],
    parks: [{ label: { en: 'Park' }, color: '#38c078' }],
  },
  titles: { roads: { en: 'Roads' }, pois: { en: 'Shops' }, parks: { en: 'Parks' } },
};
const story = (step: Record<string, unknown>) => ({ steps: [step] });
type Row = { label: string | null; cls: string; style: string };
const swatches = (box: HTMLElement): Row[] => [...box.querySelectorAll('li')].map((li) => {
  const sw = li.querySelector('.lg-sw') as HTMLElement;
  return { label: li.textContent, cls: sw?.className ?? '', style: sw?.getAttribute('style') ?? '' };
});

describe('the legend symbols follow the geometry', () => {
  it('a module legend item takes its layer type: a line, a dot, a square', () => {
    const box = buildLegend(document.createElement('div'), null, player(), story({ 'x-modules': ['roads', 'pois', 'parks'] }), place, 'en');
    const rows = swatches(box);
    expect(rows).toHaveLength(3);
    const [road, shop, park] = rows as [Row, Row, Row];
    expect(road.cls).toContain('lg-ln');
    // its width and its dash, as the layer draws it (4 px, 2 and 1 line widths)
    expect(road.style).toContain('height:4px');
    expect(road.style).toContain('repeating-linear-gradient(90deg, #123456 0 8.0px, transparent 8.0px 12.0px)');
    expect(shop.cls).toContain('lg-pt');
    expect(park.cls).toBe('lg-sw');
    expect(park.style).toContain('background:#38c078');
  });

  it("a step key's items: a line shape is a line, a dot a dot, an item naming a legend item takes its kind", () => {
    const key = { title: { en: 'Line of sight' }, items: [
      { color: '#00b4d8', shape: 'line', label: { en: 'The scan' } },
      { color: '#b7791f', shape: 'dot', label: { en: 'The eye' } },
      { color: '#123456', of: 'legend:roads:0', label: { en: 'The road' } },
      { color: '#2171b5', label: { en: 'Flood zone' } },
    ] };
    const box = buildLegend(document.createElement('div'), null, player(), story({ 'x-modules': [], 'x-key': key }), place, 'en');
    const rows = swatches(box);
    expect(rows).toHaveLength(4);
    const [scan, eye, road, zone] = rows as [Row, Row, Row, Row];
    expect(scan.cls).toContain('lg-ln');
    expect(scan.style).toContain('background:#00b4d8');
    expect(eye.cls).toContain('lg-pt');
    expect(road.cls).toContain('lg-ln');
    expect(road.style).toContain('height:4px');
    expect(zone.cls).toBe('lg-sw');
  });

  it("the scene's own rows of the step (the Video's legend) come first, each with its symbol", () => {
    const scene = { legend: () => [{ kind: 'title', label: 'Legend' }, { kind: 'line', label: 'My ride, October 2024', color: '#00b8d9', width: 3.5 }, { kind: 'dashed', label: 'Unpaved road', color: '#4a3f35', width: 1.8, dash: [3, 1.5] }] };
    const box = buildLegend(document.createElement('div'), null, player(), story({ 'x-modules': ['parks'] }), place, 'en', () => [], scene);
    const rows = swatches(box);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const [ride, unpaved] = rows as [Row, Row, ...Row[]];
    expect(ride.label).toBe('My ride, October 2024');
    expect(ride.cls).toContain('lg-ln');
    expect(ride.style).toContain('height:3.5px');
    expect(unpaved.style).toContain('repeating-linear-gradient');
    // the module's own items give way to the Video's words, and its title with them
    expect(box.textContent).not.toContain('Parks');
    expect(rows.some((r) => r.label === 'Park')).toBe(false);
  });

  it('no title stands with nothing under it', () => {
    const heads = (step: Record<string, unknown>, at: object = place) =>
      [...buildLegend(document.createElement('div'), null, player(), story(step), at, 'en').querySelectorAll('.lg-head')].map((p) => p.textContent);
    const key = { title: { en: 'The roads and their state' }, items: [{ color: '#f2b632', shape: 'line', label: { en: 'Open' } }] };
    // the step's key explains the map: the layer's bare title is left out
    expect(heads({ 'x-modules': ['roads'], 'x-key': key })).toEqual(['The roads and their state']);
    // a layer with no legend of its own, beside one that has it
    expect(heads({ 'x-modules': ['roads', 'parks'] }, { ...place, legends: { ...place.legends, parks: [] } })).toEqual(['Roads']);
    // a step with nothing to explain still names its layers, so the box is not empty
    expect(heads({ 'x-modules': ['roads'], 'x-effects': { legendNone: true } })).toEqual(['Roads']);
  });
});
