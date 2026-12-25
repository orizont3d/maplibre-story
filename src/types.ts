// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The story format, version 1. The same shape is published as a JSON Schema in `schema/story.v1.json`.
 */

/** A text in one language (a plain string) or in several, keyed by language code (`{ "en": "...", "ro": "..." }`). */
export type Text = string | Record<string, string>;

/** Where the map looks during a step. */
export interface StoryCamera {
  /** `[longitude, latitude]` in degrees. */
  center: [number, number];
  /** MapLibre zoom level, 0 to 24. */
  zoom: number;
  /** Degrees clockwise from north. Defaults to 0. */
  bearing?: number;
  /** Degrees from looking straight down, 0 to 85. Defaults to 0. */
  pitch?: number;
}

/** The state a step asks of one style layer. A field left out keeps the layer as it was. */
export interface LayerState {
  /** Sets the `visibility` layout property. */
  visible?: boolean;
  /** Sets the opacity paint property (or properties) that fit the layer type, 0 to 1. */
  opacity?: number;
  /** A MapLibre filter expression; `null` removes the filter. */
  filter?: unknown;
}

/** One step of a story: where the camera goes, how long the step lasts, its texts and the layer states it sets. */
export interface Step {
  /** Where the map looks once the flight into the step has landed. */
  camera: StoryCamera;
  /** Seconds the step lasts, the flight into it included. */
  duration: number;
  /**
   * Seconds of flight at the start of the step, from the previous step's camera to this one.
   * Left out: chosen from the distance, at most half of `duration`. Ignored on the first step.
   */
  flight?: number;
  /** The step's title. */
  title?: Text;
  /** The step's text. The page and the step list split it into paragraphs on blank lines. */
  text?: Text;
  /** Layer id to the state the layer takes from this step on. */
  layers?: Record<string, LayerState>;
}

/** A story: steps played one after the other. */
export interface Story {
  /** The format version, always 1. */
  version: 1;
  /** An identifier for the story; a non-empty string when given. */
  id?: string;
  /** The story's title. */
  title?: Text;
  /** Preferred language order, used to pick from multilingual texts. */
  lang?: string[];
  /** The steps in playing order; at least one. */
  steps: Step[];
}

/** A camera as `map.jumpTo` takes it. */
export interface CameraOptions {
  /** `[longitude, latitude]` in degrees. */
  center: [number, number];
  /** MapLibre zoom level. */
  zoom: number;
  /** Degrees clockwise from north. */
  bearing: number;
  /** Degrees from looking straight down. */
  pitch: number;
}

/** Viewport size in CSS pixels. The flight path depends on it, so an export must use the live size. */
export interface Viewport {
  /** Width in CSS pixels. */
  width: number;
  /** Height in CSS pixels. */
  height: number;
}
