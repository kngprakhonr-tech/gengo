/**
 * Canonical per-pose geometry, frame anchors, and timing constants
 * for Kero's 24-frame (1,920 ms) animated rig shared by KeroPond and KeroWardrobe.
 *
 * Local coordinate origin (0, 0) is the center of Kero's feet on the pad surface.
 * All three poses ('idle', 'snack', 'cheer') are normalized to a consistent
 * 54 SVG-unit body height measured from clean source frames (excluding sparkles/props).
 */

export type KeroPoseId = 'idle' | 'snack' | 'cheer';

export const KERO_LOOP_MS = 1920;
export const KERO_FRAME_COUNT = 24;
export const KERO_FRAME_MS = KERO_LOOP_MS / KERO_FRAME_COUNT; // 80 ms

export interface KeroAnchorPoint {
  x: number;
  y: number;
}

export interface KeroRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KeroPoseFrameOffset {
  dx: number;
  dyHead: number;
  dyNeck: number;
  dyPin: number;
  dyFoot: number;
  rot: number;
  shadowScaleX: number;
}

export interface KeroPoseSpec {
  id: KeroPoseId;
  sheetUrl: string;
  staticUrl: string;
  frameCount: number;
  frameSize: number;
  renderSize: number;
  imgX: number;
  imgY: number;
  clip: KeroRect;
  visibleBounds: KeroRect;
  bodyHeight: number;
  headScale: number;
  scarfScale: number;
  anchors: {
    head: KeroAnchorPoint;
    neck: KeroAnchorPoint;
    pin: KeroAnchorPoint;
    shadow: { x: number; y: number; rx: number; ry: number };
    feet: KeroAnchorPoint;
  };
  /** Precomputed CSS keyframe animation names matching src/index.css */
  animNames: {
    sprite: string;
    hat: string;
    scarf: string;
    pin: string;
    shadow: string;
  };
}

export const KERO_POSES: Record<KeroPoseId, KeroPoseSpec> = {
  idle: {
    id: 'idle',
    sheetUrl: '/frogs/sprites/peace-sheet.webp',
    staticUrl: '/frogs/static/peace.webp',
    frameCount: KERO_FRAME_COUNT,
    frameSize: 160,
    renderSize: 112.21,
    imgX: -46.99,
    imgY: -89.77,
    clip: { x: -31.35, y: -74.13, width: 80.23, height: 78.83 },
    visibleBounds: { x: -27.35, y: -70.13, width: 72.23, height: 70.83 },
    bodyHeight: 54,
    headScale: 1.0,
    scarfScale: 1.0,
    anchors: {
      head: { x: 0, y: -55.0 },
      neck: { x: 0, y: -23.76 },
      pin: { x: 9.82, y: -15.12 },
      shadow: { x: 0, y: -1, rx: 24.5, ry: 5.8 },
      feet: { x: 0, y: 0 },
    },
    animNames: {
      sprite: 'ksKeroSpriteIdle',
      hat: 'ksKeroHatIdle',
      scarf: 'ksKeroScarfIdle',
      pin: 'ksKeroPinIdle',
      shadow: 'ksKeroShadowIdle',
    },
  },
  snack: {
    id: 'snack',
    sheetUrl: '/frogs/sprites/eat-sheet.webp',
    staticUrl: '/frogs/static/eat.webp',
    frameCount: KERO_FRAME_COUNT,
    frameSize: 200,
    renderSize: 192.86,
    imgX: -70.39,
    imgY: -162.0,
    clip: { x: -39.68, y: -140.93, width: 133.36, height: 146.86 },
    visibleBounds: { x: -35.68, y: -136.93, width: 125.36, height: 138.86 },
    bodyHeight: 54,
    headScale: 1.06,
    scarfScale: 1.16,
    anchors: {
      head: { x: 0, y: -56.5 },
      neck: { x: 0, y: -25.92 },
      pin: { x: -10.61, y: -14.04 },
      shadow: { x: 0, y: -1, rx: 25.5, ry: 5.8 },
      feet: { x: 0, y: 0 },
    },
    animNames: {
      sprite: 'ksKeroSpriteSnack',
      hat: 'ksKeroHatSnack',
      scarf: 'ksKeroScarfSnack',
      pin: 'ksKeroPinSnack',
      shadow: 'ksKeroShadowSnack',
    },
  },
  cheer: {
    id: 'cheer',
    sheetUrl: '/frogs/sprites/heart-beam-sheet.webp',
    staticUrl: '/frogs/static/heart-beam.webp',
    frameCount: KERO_FRAME_COUNT,
    frameSize: 200,
    renderSize: 257.14,
    imgX: -83.57,
    imgY: -177.43,
    clip: { x: -40.0, y: -105.57, width: 179.0, height: 117.29 },
    visibleBounds: { x: -36.0, y: -101.57, width: 171.0, height: 109.29 },
    bodyHeight: 54,
    headScale: 1.08,
    scarfScale: 1.16,
    anchors: {
      head: { x: 0, y: -56.0 },
      neck: { x: 0, y: -25.92 },
      pin: { x: -12.96, y: -14.04 },
      shadow: { x: 0, y: -1, rx: 26.5, ry: 5.8 },
      feet: { x: 0, y: 0 },
    },
    animNames: {
      sprite: 'ksKeroSpriteCheer',
      hat: 'ksKeroHatCheer',
      scarf: 'ksKeroScarfCheer',
      pin: 'ksKeroPinCheer',
      shadow: 'ksKeroShadowCheer',
    },
  },
};

/**
 * Circular distance between two timestamps within a repeating loop of length `periodMs`.
 */
export function circularPhaseDistanceMs(
  aMs: number,
  bMs: number,
  periodMs: number = KERO_LOOP_MS
): number {
  const diff = (((aMs - bMs) % periodMs) + periodMs) % periodMs;
  return Math.min(diff, periodMs - diff);
}
