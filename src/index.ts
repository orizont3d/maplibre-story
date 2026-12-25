// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
export type { CameraOptions, LayerState, Step, Story, StoryCamera, Text, Viewport } from './types.js';
export { validateStory, parseStory, MAX_LATITUDE, MAX_PITCH, MAX_ZOOM, type StoryError, type ValidationResult } from './validate.js';
export { cubicBezier, glide, FLIGHT_EASE } from './ease.js';
export { flightPath, RHO, DEFAULT_VIEWPORT, type FlightPath } from './flight.js';
export {
  cameraAt,
  stepAt,
  stepStart,
  stepCamera,
  totalSeconds,
  flightSeconds,
  frameTimes,
  layerStateAt,
  storyLayerIds,
  type StepPosition,
  type TimelineOptions,
} from './timeline.js';
export { resolveText } from './text.js';
export { OPACITY_PROPERTIES } from './layers.js';
export {
  applyMotions, fitStory, motionsOf, motionEnd, motionProperties, progress, settle, countAt, tween, outlineGradient, revealOpacity, clamp01,
  type Motion, type Padding,
} from './motion.js';
export type { StoryMap } from './map.js';
export { StoryPlayer, type StoryMode, type StoryPlayerOptions, type StoryPlayerEvents, type StepEvent } from './player.js';
export { renderStoryText, type StoryText, type StoryTextOptions, type StoryTextLabels } from './story-text.js';
export { StoryControl, type StoryControlLabels, type StoryControlOptions } from './control.js';
export { attachEffects, effectsOf, type Effect, type EffectContext, type EffectsOptions } from './effects.js';
export { attachVideo, VIDEO_EN, type Video, type VideoLabels } from './video.js';
export { renderStoryPage, type StoryPage, type StoryPageOptions, type StoryPageLabels, type StoryLayout } from './page.js';
export { mountStory, DEFAULT_STYLE, type MountOptions, type MountedStory } from './mount.js';
