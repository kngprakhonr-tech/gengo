import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';
import { UiLanguage } from '../types/sign';
import { BACKDROP_DIORAMA_THEMES, Wearable3DId } from '../utils/webgl3d/geometry';
import { KeroWardrobeRenderer } from '../utils/webgl3d/renderer';

interface KeroWardrobe3DViewerProps {
  itemId: Wearable3DId;
  itemName: string;
  backdropId: string | null;
  isLocked: boolean;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  fallback2D: React.ReactNode;
}

const DEFAULT_YAW = 0;
const DEFAULT_PITCH = 18;
const MIN_PITCH = -22;
const MAX_PITCH = 44;

function normalizeYaw(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

function angleLabel(yawDeg: number, lang: UiLanguage): string {
  const y = normalizeYaw(yawDeg);
  if (y <= 25 || y >= 335) return lang === 'en' ? `Front · ${y}°` : `มุมด้านหน้า · ${y}°`;
  if (y >= 155 && y <= 205) return lang === 'en' ? `Back · ${y}°` : `มุมด้านหลัง · ${y}°`;
  if (y > 25 && y < 155) return lang === 'en' ? `Right side · ${y}°` : `มุมด้านขวา · ${y}°`;
  return lang === 'en' ? `Left side · ${y}°` : `มุมด้านซ้าย · ${y}°`;
}

/**
 * Lazy-loaded interactive procedural 3D wardrobe diorama viewer.
 * Zero continuous idle render loop — renders strictly on demand during drags,
 * button/keyboard steps, resizes, or item changes, and disposes cleanly on unmount.
 */
export const KeroWardrobe3DViewer: React.FC<KeroWardrobe3DViewerProps> = ({
  itemId,
  itemName,
  backdropId,
  isLocked,
  uiLanguage,
  reducedMotion,
  fallback2D,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<KeroWardrobeRenderer | null>(null);

  const yawRef = useRef<number>(DEFAULT_YAW);
  const pitchRef = useRef<number>(DEFAULT_PITCH);
  const velRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const draggingRef = useRef<{
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    captured: boolean;
  } | null>(null);

  const [webglStatus, setWebglStatus] = useState<'ready' | 'fallback'>('ready');
  const [fallbackReason, setFallbackReason] = useState<'unavailable' | 'lost' | null>(null);
  const [displayYaw, setDisplayYaw] = useState<number>(DEFAULT_YAW);
  const [displayPitch, setDisplayPitch] = useState<number>(DEFAULT_PITCH);

  const propsRef = useRef({ itemId, backdropId, isLocked, reducedMotion });
  propsRef.current = { itemId, backdropId, isLocked, reducedMotion };

  const stopInertia = useCallback(() => {
    velRef.current = 0;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawFrame = useCallback(() => {
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!renderer || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 280));
    const h = Math.max(180, Math.round(rect.height || 210));
    renderer.render({
      width: w,
      height: h,
      itemId: propsRef.current.itemId,
      backdropId: propsRef.current.backdropId,
      yawDeg: yawRef.current,
      pitchDeg: pitchRef.current,
      isLocked: propsRef.current.isLocked,
    });
  }, []);

  const syncLabels = useCallback(() => {
    setDisplayYaw(normalizeYaw(yawRef.current));
    setDisplayPitch(Math.round(pitchRef.current));
  }, []);

  const stepAngle = useCallback(
    (deltaYaw: number, deltaPitch = 0) => {
      stopInertia();
      yawRef.current = normalizeYaw(yawRef.current + deltaYaw);
      pitchRef.current = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitchRef.current + deltaPitch));
      drawFrame();
      syncLabels();
    },
    [drawFrame, stopInertia, syncLabels]
  );

  const resetView = useCallback(() => {
    stopInertia();
    yawRef.current = DEFAULT_YAW;
    pitchRef.current = DEFAULT_PITCH;
    drawFrame();
    syncLabels();
  }, [drawFrame, stopInertia, syncLabels]);

  const startInertia = useCallback(() => {
    if (propsRef.current.reducedMotion || Math.abs(velRef.current) < 0.08) {
      velRef.current = 0;
      return;
    }
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(48, Math.max(4, now - last));
      last = now;
      yawRef.current = normalizeYaw(yawRef.current + velRef.current * dt);
      velRef.current *= Math.pow(0.92, dt / 16.67);
      drawFrame();
      setDisplayYaw(normalizeYaw(yawRef.current));

      if (Math.abs(velRef.current) >= 0.015) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        velRef.current = 0;
      }
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [drawFrame]);

  // Initialize WebGL renderer once; handle context loss/restore cleanly
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const init = () => {
      try {
        rendererRef.current?.dispose();
        rendererRef.current = new KeroWardrobeRenderer(canvas);
        setWebglStatus('ready');
        setFallbackReason(null);
        drawFrame();
      } catch {
        rendererRef.current = null;
        setWebglStatus('fallback');
        setFallbackReason('unavailable');
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      stopInertia();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      setWebglStatus('fallback');
      setFallbackReason('lost');
    };

    const onContextRestored = () => {
      init();
    };

    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    init();

    const onResize = () => drawFrame();
    window.addEventListener('resize', onResize);

    return () => {
      stopInertia();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, [drawFrame, stopInertia]);

  // Re-render on demand whenever selected item, backdrop, or lock state changes
  useEffect(() => {
    if (webglStatus === 'ready') {
      drawFrame();
    }
  }, [itemId, backdropId, isLocked, webglStatus, drawFrame]);

  // Stop inertia immediately if reduced motion is turned on while open
  useEffect(() => {
    if (reducedMotion) {
      stopInertia();
    }
  }, [reducedMotion, stopInertia]);

  // Keep the 3D stage (and especially the WebGL fallback notice) scrolled into view
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof el.scrollIntoView !== 'function') return;
    el.scrollIntoView({ block: webglStatus === 'fallback' ? 'start' : 'nearest' });
  }, [webglStatus]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (webglStatus !== 'ready') return;
    stopInertia();
    draggingRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      captured: false,
    };
    if (e.pointerType === 'mouse' && typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current.captured = true;
      } catch {
        // ignore capture errors
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - drag.startX;
    const totalDy = e.clientY - drag.startY;
    // Allow natural vertical page scroll on touch unless horizontal rotation intent is clear
    if (!drag.captured && drag.pointerType === 'touch') {
      if (Math.abs(totalDy) > 10 && Math.abs(totalDy) > Math.abs(totalDx)) {
        draggingRef.current = null;
        return;
      }
      if (Math.abs(totalDx) > 6 && Math.abs(totalDx) > Math.abs(totalDy)) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.captured = true;
        } catch {
          // ignore
        }
      } else {
        return;
      }
    }

    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    const now = performance.now();
    const dt = Math.max(4, now - drag.lastTime);

    yawRef.current = normalizeYaw(yawRef.current + dx * 0.72);
    pitchRef.current = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitchRef.current - dy * 0.35));
    velRef.current = reducedMotion ? 0 : Math.max(-0.55, Math.min(0.55, (dx * 0.6) / dt));

    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    drawFrame();
    setDisplayYaw(normalizeYaw(yawRef.current));
    setDisplayPitch(Math.round(pitchRef.current));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>, cancelled = false) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.captured && typeof e.currentTarget.releasePointerCapture === 'function') {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    draggingRef.current = null;
    if (cancelled || reducedMotion) {
      stopInertia();
    } else {
      startInertia();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepAngle(-30);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepAngle(30);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepAngle(0, 10);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepAngle(0, -10);
    } else if (e.key === 'Home' || e.key === 'r' || e.key === 'R' || e.key === '0') {
      e.preventDefault();
      resetView();
    }
  };

  const statusText = angleLabel(displayYaw, uiLanguage);
  const theme = BACKDROP_DIORAMA_THEMES[backdropId ?? 'bg-pond'] ?? BACKDROP_DIORAMA_THEMES['bg-pond'];
  const toCss = (rgb: [number, number, number]) =>
    `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`;

  return (
    <div
      ref={stageRef}
      data-3d-stage="true"
      data-item={itemId}
      data-yaw={displayYaw}
      data-pitch={displayPitch}
      data-webgl-status={webglStatus}
      className="flex w-full flex-col items-center gap-3"
    >
      {webglStatus === 'fallback' ? (
        <div className="flex w-full flex-col items-center gap-2">
          <div
            role="status"
            className="w-full rounded-control border border-ks-reward-depth bg-ks-reward-soft px-3 py-2 text-center text-xs font-bold text-ks-reward-ink"
          >
            {fallbackReason === 'lost'
              ? uiLanguage === 'en'
                ? '3D view paused after graphics reset. Showing 2D preview so you can keep equipping items.'
                : 'ระบบกราฟิก 3 มิติรีเซ็ตชั่วคราว แสดงตัวอย่างแบบ 2 มิติให้ใช้งานต่อได้ตามปกติ'
              : uiLanguage === 'en'
                ? '3D rendering is unavailable on this browser. Showing 2D preview with full wardrobe controls.'
                : 'อุปกรณ์นี้ไม่รองรับการแสดงผล 3 มิติ แสดงตัวอย่างแบบ 2 มิติพร้อมปุ่มสวมใส่ครบถ้วน'}
          </div>
          {fallback2D}
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="group"
            data-3d-keyboard-stage="true"
            aria-label={
              uiLanguage === 'en'
                ? `3D preview of ${itemName}. Drag or use arrow keys to rotate.`
                : `ตัวอย่าง 3 มิติของ${itemName} ลากหรือกดปุ่มลูกศรเพื่อหมุนดูรอบด้าน`
            }
            onKeyDown={handleKeyDown}
            className="ks-focus-ring relative flex h-[220px] w-full max-w-xs items-center justify-center overflow-hidden rounded-panel border-2 border-ks-border"
            style={{
              background: `linear-gradient(180deg, ${toCss(theme.bgTop)} 0%, ${toCss(theme.bgBottom)} 100%)`,
            }}
          >
            <canvas
              ref={canvasRef}
              width={280}
              height={220}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerEnd(e, false)}
              onPointerCancel={(e) => handlePointerEnd(e, true)}
              className="h-full w-full cursor-grab select-none active:cursor-grabbing"
              style={{ touchAction: 'pan-y pinch-zoom' }}
            />
            <span
              aria-live="polite"
              className="pointer-events-none absolute top-2.5 right-2.5 rounded-full border border-ks-border bg-ks-surface/95 px-2.5 py-0.5 text-[11px] font-bold text-ks-ink tabular-nums shadow-sm"
            >
              {statusText}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => stepAngle(-45)}
              aria-label={uiLanguage === 'en' ? 'Rotate left 45 degrees' : 'หมุนซ้าย 45 องศา'}
              className="ks-focus-ring inline-flex min-h-[48px] items-center gap-1 rounded-control border-2 border-ks-border bg-ks-surface px-3 text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{uiLanguage === 'en' ? 'Left' : 'หมุนซ้าย'}</span>
            </button>

            <button
              type="button"
              onClick={resetView}
              className="ks-focus-ring inline-flex min-h-[48px] items-center rounded-control border-2 border-ks-primary-depth bg-ks-primary-soft px-3.5 text-xs font-bold text-ks-ink hover:bg-ks-primary"
            >
              {uiLanguage === 'en' ? 'Front view' : 'มุมด้านหน้า'}
            </button>

            <button
              type="button"
              onClick={() => stepAngle(45)}
              aria-label={uiLanguage === 'en' ? 'Rotate right 45 degrees' : 'หมุนขวา 45 องศา'}
              className="ks-focus-ring inline-flex min-h-[48px] items-center gap-1 rounded-control border-2 border-ks-border bg-ks-surface px-3 text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
            >
              <span>{uiLanguage === 'en' ? 'Right' : 'หมุนขวา'}</span>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default KeroWardrobe3DViewer;
