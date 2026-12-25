// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { parseStory, validateStory } from '../src/index.js';
import { loadExample, tinyStory } from './helpers.js';

const schema = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'schema', 'story.v1.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
const schemaValid = ajv.compile(schema);

const base = () => tinyStory() as unknown as Record<string, any>;
const variant = (f: (s: Record<string, any>) => void) => { const s = base(); f(s); return s; };

describe('validateStory', () => {
  it('accepts the example and the tiny story, as the schema does', () => {
    for (const s of [loadExample(), tinyStory()]) {
      expect(validateStory(s)).toMatchObject({ ok: true, errors: [] });
      expect(schemaValid(s), JSON.stringify(schemaValid.errors)).toBe(true);
    }
  });

  it('has the published $id', () => {
    expect(schema.$id).toBe('https://orizont3d.com/schemas/story/v1.json');
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
  });

  const invalid: Array<[string, unknown, string]> = [
    ['not an object', 42, 'story must be an object'],
    ['wrong version', variant((s) => { s.version = 2; }), 'version must be 1'],
    ['no steps', variant((s) => { s.steps = []; }), 'steps must be a non-empty array'],
    ['zoom too high', variant((s) => { s.steps[2].camera.zoom = 30; }), 'steps[2].camera.zoom must be a number between 0 and 24'],
    ['zoom missing', variant((s) => { delete s.steps[1].camera.zoom; }), 'steps[1].camera.zoom must be a number between 0 and 24'],
    ['latitude past Mercator', variant((s) => { s.steps[0].camera.center = [0, 89]; }), 'steps[0].camera.center[1] must be a number between -85.051129 and 85.051129'],
    ['center of three', variant((s) => { s.steps[0].camera.center = [0, 0, 0]; }), 'steps[0].camera.center must be [longitude, latitude]'],
    ['pitch too high', variant((s) => { s.steps[0].camera.pitch = 90; }), 'steps[0].camera.pitch must be a number between 0 and 85'],
    ['duration zero', variant((s) => { s.steps[1].duration = 0; }), 'steps[1].duration must be a number of seconds greater than 0'],
    ['negative flight', variant((s) => { s.steps[1].flight = -1; }), 'steps[1].flight must be a number of seconds, 0 or more'],
    ['opacity above 1', variant((s) => { s.steps[1].layers.water.opacity = 2; }), 'steps[1].layers.water.opacity must be a number between 0 and 1'],
    ['visible not boolean', variant((s) => { s.steps[0].layers.roads.visible = 'yes'; }), 'steps[0].layers.roads.visible must be true or false'],
    ['filter a string', variant((s) => { s.steps[0].layers.roads.filter = 'kind'; }), 'steps[0].layers.roads.filter must be a filter expression (an array), a boolean or null'],
    ['unknown field', variant((s) => { s.steps[0].day = 3; }), 'steps[0].day is not a known field (extensions must start with "x-")'],
    ['bad language key', variant((s) => { s.title = { english: 'Tiny' }; }), 'title.english must be keyed by a language code such as "en" or "pt-BR"'],
    ['empty text object', variant((s) => { s.steps[0].text = {}; }), 'steps[0].text must have at least one language'],
    ['text a number', variant((s) => { s.steps[0].text = 5; }), 'steps[0].text must be a string or an object of strings keyed by language code'],
    ['lang not codes', variant((s) => { s.lang = ['en', 'English'] }), 'lang[1] must be a language code such as "en" or "pt-BR"'],
  ];

  it.each(invalid)('rejects %s with a worded message, as the schema does', (_name, input, message) => {
    const r = validateStory(input);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.message)).toContain(message);
    expect(schemaValid(input)).toBe(false);
  });

  it('reports every problem, not only the first', () => {
    const r = validateStory(variant((s) => { s.steps[0].camera.zoom = -1; s.steps[2].duration = 'long'; }));
    expect(r.errors.map((e) => e.path)).toEqual(['steps[0].camera.zoom', 'steps[2].duration']);
  });

  it('checks a flight longer than its step (the one rule the schema cannot express)', () => {
    const s = variant((x) => { x.steps[1].flight = 5; });
    expect(validateStory(s).errors[0]?.message).toBe('steps[1].flight must not be longer than the step duration (4 s)');
    expect(schemaValid(s)).toBe(true);
  });

  it('lets x- extensions through, in both', () => {
    const s = variant((x) => { x['x-editor'] = { v: 1 }; x.steps[0]['x-note'] = 'ok'; x.steps[0].camera['x-fov'] = 30; });
    expect(validateStory(s).ok).toBe(true);
    expect(schemaValid(s)).toBe(true);
  });

  it('parseStory throws with every message', () => {
    expect(() => parseStory({ version: 1, steps: [{ camera: { center: [0, 0], zoom: 99 }, duration: 1 }] })).toThrow(
      /steps\[0\]\.camera\.zoom must be a number between 0 and 24/,
    );
    expect(parseStory(tinyStory()).steps).toHaveLength(3);
  });
});
