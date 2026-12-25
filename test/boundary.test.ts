// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '..', 'src');
const allowed = new Set<string>([]); // no runtime dependencies; maplibre-gl is never imported at runtime

describe('package boundary', () => {
  it('src imports only its own files (record/ may use the player, never the reverse)', () => {
    for (const f of readdirSync(src, { recursive: true }) as string[]) {
      if (!f.endsWith('.ts')) continue;
      const code = readFileSync(join(src, f), 'utf8');
      for (const m of code.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
        const spec = m[1]!;
        const inside = spec.startsWith('.') && !relative(src, resolve(src, dirname(f), spec)).startsWith('..');
        const ok = inside || allowed.has(spec);
        expect(ok, `${f} imports ${spec}`).toBe(true);
      }
      if (!f.startsWith('record')) expect(code, `${f} imports the record entry`).not.toMatch(/from\s+['"]\.\/record\//);
      expect(code).not.toMatch(/\bimport\(/);
      expect(code).not.toMatch(new RegExp('/' + 'home' + '/'));
    }
  });
});
