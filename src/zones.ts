// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The text on the frame: a step's `x-overlay`, a list of zones. A zone is a headline, a line or a source note.
 */
import { resolveText } from './text.js';
import type { Step, Text } from './types.js';

/** What a zone is: a headline, a line, or a source note. */
export type ZoneKind = 'headline' | 'line' | 'source';
/** A zone may show for part of its step only: `start` / `end`, seconds from the step's start. */
export interface Zone {
  /** The zone's kind; `line` when the story does not give one. */
  kind: ZoneKind;
  /** The text in the chosen language; an empty string when the zone has none. */
  text: string;
  /** Seconds from the step's start when the zone appears; left out, it shows from the start. */
  start?: number;
  /** Seconds from the step's start when the zone goes; left out, it shows to the end of the step. */
  end?: number
}

interface RawZone { kind?: ZoneKind; text: Text; start?: number; end?: number }

/** The zones of a step in one language. A step with no `x-overlay` has none. */
export function zonesOf(step: Step, lang: string): Zone[] {
  const raw = (step as unknown as Record<string, unknown>)['x-overlay'];
  if (!Array.isArray(raw)) return [];
  return (raw as RawZone[]).map((z) => ({ kind: z.kind ?? 'line', text: resolveText(z.text, [lang]) ?? '',
    ...(typeof z.start === 'number' ? { start: z.start } : {}), ...(typeof z.end === 'number' ? { end: z.end } : {}) }));
}

/** Whether a zone shows `local` seconds into its step. */
export function zoneShows(z: Zone, local: number): boolean {
  return (z.start === undefined || local >= z.start) && (z.end === undefined || local < z.end);
}
