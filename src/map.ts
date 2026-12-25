// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The part of a `maplibregl.Map` the story uses. A MapLibre map fits it as is; tests can pass a stand in.
 * Create the player once the style has loaded (`map.on('load', ...)`), so the story's layers exist.
 */
export interface StoryMap {
  /** Moves the camera at once, with no animation (MapLibre `Map.jumpTo`). */
  jumpTo(options: { center: [number, number]; zoom: number; bearing: number; pitch: number }): unknown;
  /** The style layer with this id, or undefined when the style has none. */
  getLayer(id: string): { type: string } | undefined;
  /** The value of a layout property of a layer. */
  getLayoutProperty(layerId: string, name: string): unknown;
  /** Sets a layout property of a layer (the player sets only `visibility`). */
  setLayoutProperty(layerId: string, name: string, value: unknown): unknown;
  /** The value of a paint property of a layer. */
  getPaintProperty(layerId: string, name: string): unknown;
  /** Sets a paint property of a layer (opacities, and the properties a step's motions change). */
  setPaintProperty(layerId: string, name: string, value: unknown): unknown;
  /** The layer's filter expression. */
  getFilter(layerId: string): unknown;
  /** Sets the layer's filter; the player passes `null` to remove it. */
  setFilter(layerId: string, filter?: unknown): unknown;
  /** The map's container element; its size is the viewport of the flights unless one is given. */
  getContainer(): HTMLElement;
}
