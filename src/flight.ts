// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
/**
 * The flight between two cameras, after J. J. van Wijk and W. A. A. Nuij, "Smooth and efficient zooming and
 * panning", IEEE InfoVis 2003. Implemented from the formulas in the paper, in Web Mercator world coordinates
 * (0..1 across the world), so the path looks the same at any latitude.
 */
import type { CameraOptions, Viewport } from './types.js';

/** The paper's recommended trade-off between zooming out and panning. */
export const RHO = 1.42;
/** MapLibre's world size at zoom 0, in pixels. */
const TILE_SIZE = 512;
/** The viewport a flight path uses when none is given: 1280 x 720 CSS pixels. */
export const DEFAULT_VIEWPORT: Viewport = { width: 1280, height: 720 };

const mercatorX = (lng: number) => (lng + 180) / 360;
const mercatorY = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
const lngOf = (x: number) => x * 360 - 180;
const latOf = (y: number) => (360 / Math.PI) * Math.atan(Math.exp(((180 - y * 360) * Math.PI) / 180)) - 90;

/** Longitude folded into -180..180. */
const wrapLng = (lng: number) => {
  const w = ((((lng + 180) % 360) + 360) % 360) - 180;
  return w === -180 && lng > 0 ? 180 : w;
};
/** The signed shortest turn from bearing a to bearing b, in -180..180. */
const shortestTurn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

/** A flight between two cameras, from `flightPath`. */
export interface FlightPath {
  /** The path length in the paper's units (screen widths, logarithmic in zoom). 0 when only bearing or pitch change. */
  length: number;
  /** The camera at progress p (0..1 along the path). p = 0 and p = 1 return the two cameras exactly. */
  at(p: number): CameraOptions;
}

const copy = (c: CameraOptions): CameraOptions => ({ center: [c.center[0], c.center[1]], zoom: c.zoom, bearing: c.bearing, pitch: c.pitch });

/** The optimal zoom and pan path from `from` to `to`, crossing the antimeridian when that is shorter. */
export function flightPath(from: CameraOptions, to: CameraOptions, viewport: Viewport = DEFAULT_VIEWPORT, rho = RHO): FlightPath {
  const px = Math.max(viewport.width, viewport.height, 1);
  const x0 = mercatorX(from.center[0]), y0 = mercatorY(from.center[1]);
  let x1 = mercatorX(to.center[0]);
  const y1 = mercatorY(to.center[1]);
  // The shorter way round: at most half a world east or west.
  if (x1 - x0 > 0.5) x1 -= 1;
  else if (x0 - x1 > 0.5) x1 += 1;

  // Visible width in world units at each end.
  const w0 = px / (TILE_SIZE * 2 ** from.zoom);
  const w1 = px / (TILE_SIZE * 2 ** to.zoom);
  const dx = x1 - x0, dy = y1 - y0;
  const u1 = Math.hypot(dx, dy);
  const rho2 = rho * rho;
  const turn = shortestTurn(from.bearing, to.bearing);

  let length: number;
  let uOf: (s: number) => number; // distance traveled along the line, world units
  let wOf: (s: number) => number; // visible width, world units

  if (u1 < 1e-12) {
    // No pan: a pure zoom (equation for u1 = 0 in the paper).
    const k = w1 < w0 ? -1 : 1;
    length = Math.abs(Math.log(w1 / w0)) / rho;
    uOf = () => 0;
    wOf = (s) => w0 * Math.exp(k * rho * s);
  } else {
    const b = (w: number, sign: 1 | -1) => (w1 * w1 - w0 * w0 + sign * rho2 * rho2 * u1 * u1) / (2 * w * rho2 * u1);
    const r = (bi: number) => Math.log(Math.sqrt(bi * bi + 1) - bi);
    const r0 = r(b(w0, 1));
    const r1 = r(b(w1, -1));
    length = (r1 - r0) / rho;
    const cosh0 = Math.cosh(r0), sinh0 = Math.sinh(r0);
    uOf = (s) => (w0 / rho2) * cosh0 * Math.tanh(rho * s + r0) - (w0 / rho2) * sinh0;
    wOf = (s) => (w0 * cosh0) / Math.cosh(rho * s + r0);
  }
  if (!Number.isFinite(length) || length < 0) length = 0;

  return {
    length,
    at(p: number): CameraOptions {
      if (p <= 0) return copy(from);
      if (p >= 1) return copy(to);
      const s = p * length;
      const along = u1 < 1e-12 ? 0 : uOf(s) / u1;
      const zoom = length > 0 ? from.zoom + Math.log2(w0 / wOf(s)) : from.zoom + (to.zoom - from.zoom) * p;
      const bearing = from.bearing + turn * p;
      return {
        center: [wrapLng(lngOf(x0 + dx * along)), latOf(y0 + dy * along)],
        zoom,
        bearing: ((((bearing + 180) % 360) + 360) % 360) - 180,
        pitch: from.pitch + (to.pitch - from.pitch) * p,
      };
    },
  };
}
