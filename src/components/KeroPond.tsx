import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bookmark, Cookie, Droplets, Flower2, Sparkles, Trash2 } from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { KERO_LOOP_MS, KeroPoseId } from '../data/keroRigData';
import { CompanionState, WARDROBE_ITEMS } from '../state/companionStore';
import { SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { syncAnimationGroup } from '../utils/animSync';
import { getUiCopy } from '../utils/i18n';
import { getSignPrimaryLabel } from '../utils/signMedia';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { KeroRig } from './KeroRig';

interface KeroPondProps {
  companion: CompanionState;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  /** True when covered by Wardrobe/Settings/Auth sheet */
  paused?: boolean;
  /** Keys of blossoms genuinely recovered in this session so petals unfold once */
  newlyBloomedKeys?: string[];
  onMarkBlossomSeen?: (key: string) => void;
  onFeedKero: () => void;
  onWaterPond: () => void;
  onOpenSign: (signId: string, system: SignSystem) => void;
  onRemoveSavedSign: (system: SignSystem, signId: string) => void;
  onOpenWardrobe: () => void;
}

interface WaterRipple {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
}

interface ActiveDroplet {
  id: number;
  x: number;
  y: number;
}

const MAX_RIPPLES = 4;
const RIPPLE_LIFE_MS = 900;
const CARE_RESET_MS = 3000;
const DROPLET_IMPACT_MS = 260;

// Canonical 540×225 pond space. Kero sits at (270, 166).
// Phone (<600px) crops viewBox="70 16 400 204" so Kero fills the stage cleanly.
// Tablet (>=600px) reveals the wider 540×225 sunlit bank, side reeds, and pebbles.
const BLOSSOM_SPOTS = [
  { x: 162, y: 142 },
  { x: 378, y: 142 },
  { x: 196, y: 190 },
  { x: 344, y: 190 },
  { x: 120, y: 188 },
  { x: 420, y: 188 },
];

export const KeroPond: React.FC<KeroPondProps> = ({
  companion,
  uiLanguage,
  reducedMotion,
  paused = false,
  newlyBloomedKeys = [],
  onMarkBlossomSeen,
  onFeedKero,
  onWaterPond,
  onOpenSign,
  onRemoveSavedSign,
  onOpenWardrobe,
}) => {
  const copy = getUiCopy(uiLanguage);
  const clipId = `ks-pond-kero-${useId().replace(/:/g, '')}`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const careRowRef = useRef<HTMLDivElement | null>(null);

  const [isWide, setIsWide] = useState<boolean>(false);
  const [stackCareButtons, setStackCareButtons] = useState<boolean>(false);
  const [compactCarePadding, setCompactCarePadding] = useState<boolean>(false);
  const [isInView, setIsInView] = useState<boolean>(true);
  const [docHidden, setDocHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const [carePose, setCarePose] = useState<KeroPoseId>('idle');
  const [careNote, setCareNote] = useState<string | null>(null);
  const [ripples, setRipples] = useState<WaterRipple[]>([]);
  const [droplet, setDroplet] = useState<ActiveDroplet | null>(null);
  const [reactingBlossomKey, setReactingBlossomKey] = useState<string | null>(null);
  const [bloomingNowKeys, setBloomingNowKeys] = useState<string[]>(() =>
    newlyBloomedKeys.slice()
  );

  const careActionIdRef = useRef(0);
  const rippleIdRef = useRef(0);
  const dropletIdRef = useRef(0);
  const poseTimerRef = useRef<number | null>(null);
  const dropletTimerRef = useRef<number | null>(null);
  const reactTimerRef = useRef<number | null>(null);
  const rippleTimersRef = useRef<Map<number, number>>(new Map());
  const bloomTimersRef = useRef<Map<string, number>>(new Map());
  const prevPausedRef = useRef<boolean>(false);
  const prevReducedRef = useRef<boolean>(reducedMotion);
  const prevPoseRef = useRef<KeroPoseId>(carePose);
  const onMarkBlossomSeenRef = useRef(onMarkBlossomSeen);
  onMarkBlossomSeenRef.current = onMarkBlossomSeen;

  const scenePaused = paused || !isInView || docHidden;

  // Responsive viewBox and care-button wrapping measured against real available width & root font size
  useEffect(() => {
    const el = containerRef.current;
    const careEl = careRowRef.current;
    if (!el && !careEl) return;
    const measure = () => {
      if (el) {
        setIsWide(el.getBoundingClientRect().width >= 520);
      }
      const careWidth = careEl?.getBoundingClientRect().width ?? el?.getBoundingClientRect().width ?? 0;
      const rootPx =
        typeof window !== 'undefined'
          ? parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16
          : 16;
      setStackCareButtons(careWidth > 0 && careWidth < rootPx * 18);
      setCompactCarePadding(careWidth > 0 && careWidth < rootPx * 12);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      if (el) ro.observe(el);
      if (careEl) ro.observe(careEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Pause pond when scrolled offscreen
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause pond when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Re-sync all linked 1,920 ms animations together whenever scene resumes,
  // care pose returns/switches, or reduced motion turns off.
  useEffect(() => {
    const resumed = prevPausedRef.current && !scenePaused;
    const poseChanged = prevPoseRef.current !== carePose;
    const motionRestored = prevReducedRef.current && !reducedMotion;
    prevPausedRef.current = scenePaused;
    prevPoseRef.current = carePose;
    prevReducedRef.current = reducedMotion;
    if (!reducedMotion && !scenePaused && (resumed || poseChanged || motionRestored)) {
      const raf = window.requestAnimationFrame(() => {
        syncAnimationGroup(svgRef.current, {
          periodMs: KERO_LOOP_MS,
          resetToZero: poseChanged && !resumed,
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [scenePaused, carePose, reducedMotion]);

  // Trigger sequential petal unfold ONLY for newly recovered blossoms (never replay on revisit)
  const newlyKeySig = newlyBloomedKeys.join('|');
  useEffect(() => {
    if (newlyBloomedKeys.length === 0) return;
    setBloomingNowKeys((prev) => Array.from(new Set([...prev, ...newlyBloomedKeys])));
    for (const key of newlyBloomedKeys) {
      if (bloomTimersRef.current.has(key)) continue;
      const tid = window.setTimeout(() => {
        bloomTimersRef.current.delete(key);
        setBloomingNowKeys((prev) => prev.filter((k) => k !== key));
        onMarkBlossomSeenRef.current?.(key);
      }, 950);
      bloomTimersRef.current.set(key, tid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newlyKeySig]);

  // Clean up every timer on unmount
  useEffect(() => {
    return () => {
      if (poseTimerRef.current !== null) window.clearTimeout(poseTimerRef.current);
      if (dropletTimerRef.current !== null) window.clearTimeout(dropletTimerRef.current);
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      rippleTimersRef.current.forEach((tid) => window.clearTimeout(tid));
      rippleTimersRef.current.clear();
      bloomTimersRef.current.forEach((tid, key) => {
        window.clearTimeout(tid);
        onMarkBlossomSeenRef.current?.(key);
      });
      bloomTimersRef.current.clear();
    };
  }, []);

  const spawnRipple = useCallback(
    (x: number, y: number, rx = 34, ry = 10.5) => {
      if (reducedMotion) return;
      const id = ++rippleIdRef.current;
      setRipples((prev) => {
        const next = [...prev, { id, x, y, rx, ry }];
        if (next.length > MAX_RIPPLES) {
          const evicted = next.shift();
          if (evicted) {
            const oldTid = rippleTimersRef.current.get(evicted.id);
            if (oldTid !== undefined) {
              window.clearTimeout(oldTid);
              rippleTimersRef.current.delete(evicted.id);
            }
          }
        }
        return next;
      });
      const tid = window.setTimeout(() => {
        rippleTimersRef.current.delete(id);
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, RIPPLE_LIFE_MS);
      rippleTimersRef.current.set(id, tid);
    },
    [reducedMotion]
  );

  const schedulePoseReset = (actionId: number) => {
    if (poseTimerRef.current !== null) {
      window.clearTimeout(poseTimerRef.current);
    }
    poseTimerRef.current = window.setTimeout(() => {
      if (careActionIdRef.current === actionId) {
        setCarePose('idle');
      }
      poseTimerRef.current = null;
    }, CARE_RESET_MS);
  };

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    SIGN_ENTRIES.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const bgItem = WARDROBE_ITEMS.find((i) => i.id === companion.equipped.background);

  const firstSavedInfo = useMemo(() => {
    const firstKey = companion.saved[0];
    if (!firstKey) return null;
    const [sysRaw, signId] = firstKey.split(':');
    const system: SignSystem = sysRaw === 'isl' ? 'isl' : 'thsl';
    const entry = signMap.get(signId);
    if (!entry) return null;
    return { key: firstKey, system, entry };
  }, [companion.saved, signMap]);

  const handleFeed = () => {
    playTap();
    const actionId = ++careActionIdRef.current;
    if (dropletTimerRef.current !== null) {
      window.clearTimeout(dropletTimerRef.current);
      dropletTimerRef.current = null;
    }
    if (reactTimerRef.current !== null) {
      window.clearTimeout(reactTimerRef.current);
      reactTimerRef.current = null;
    }
    setDroplet(null);
    setReactingBlossomKey(null);
    setCarePose('snack');
    setCareNote(copy.profile.fedMessage);
    schedulePoseReset(actionId);
    onFeedKero();
  };

  const handleWater = () => {
    playTap();
    const actionId = ++careActionIdRef.current;
    setCarePose('cheer');
    setCareNote(copy.profile.wateredMessage);
    schedulePoseReset(actionId);
    onWaterPond();

    // Target nearest blossom if any, otherwise open water beside the central lily pad
    const visibleBlossoms = companion.blossoms.slice(0, BLOSSOM_SPOTS.length);
    const targetSpot = visibleBlossoms.length > 0 ? BLOSSOM_SPOTS[0] : { x: 205, y: 176 };
    const targetBlossomKey = visibleBlossoms.length > 0 ? visibleBlossoms[0].key : null;

    if (!reducedMotion) {
      if (dropletTimerRef.current !== null) window.clearTimeout(dropletTimerRef.current);
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);

      const dId = ++dropletIdRef.current;
      setDroplet({ id: dId, x: targetSpot.x, y: targetSpot.y + 4 });
      dropletTimerRef.current = window.setTimeout(() => {
        dropletTimerRef.current = null;
        if (careActionIdRef.current !== actionId) return;
        setDroplet(null);
        spawnRipple(targetSpot.x, targetSpot.y + 6, 38, 12);
        if (targetBlossomKey) {
          setReactingBlossomKey(targetBlossomKey);
          reactTimerRef.current = window.setTimeout(() => {
            reactTimerRef.current = null;
            setReactingBlossomKey((cur) => (cur === targetBlossomKey ? null : cur));
          }, 680);
        }
      }, DROPLET_IMPACT_MS);
    }
  };

  // Tap on open water spawns one local ring in SVG coordinate space without blocking scroll
  const handleWaterTap = (e: React.MouseEvent<SVGEllipseElement>) => {
    if (reducedMotion || !svgRef.current) return;
    const svg = svgRef.current;
    if (typeof svg.createSVGPoint !== 'function') return;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const local = pt.matrixTransform(ctm.inverse());
    spawnRipple(Math.round(local.x), Math.round(local.y), 28, 9);
  };

  const worldBgStyle: React.CSSProperties = bgItem?.worldMapImage
    ? {
        backgroundImage: `linear-gradient(to bottom, rgba(255,253,248,0.34), rgba(242,247,234,0.62)), url(${bgItem.worldMapImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        background: 'linear-gradient(180deg, #E8F5D4 0%, #D9EFC3 48%, #CBE5EE 100%)',
      };

  const viewBox = isWide ? '0 0 540 225' : '70 6 400 214';
  const visibleBlossoms = companion.blossoms.slice(0, BLOSSOM_SPOTS.length);

  return (
    <section
      aria-label={copy.profile.pondTitle}
      className="space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]"
    >
      <div
        data-pond-header="true"
        className="flex flex-wrap items-start justify-between gap-2.5"
      >
        <div
          data-pond-header-text="true"
          className="min-w-[min(100%,11rem)] max-w-full grow basis-[min(100%,11rem)]"
        >
          <h2 className="break-words text-lg font-bold leading-snug text-ks-ink">
            {copy.profile.pondTitle}
          </h2>
          <p className="mt-0.5 break-words text-xs font-medium text-ks-ink-secondary tabular-nums">
            {uiLanguage === 'en'
              ? `${companion.blossoms.length} blossom(s) · ${companion.saved.length} saved seed(s)`
              : `ดอกบัวที่บานแล้ว ${companion.blossoms.length} ดอก · เมล็ดคำที่บันทึก ${companion.saved.length} คำ`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenWardrobe();
          }}
          className="ks-focus-ring inline-flex min-h-[48px] max-w-full items-center gap-1.5 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3 py-2 text-left text-sm font-bold text-ks-reward-ink hover:bg-ks-reward whitespace-normal break-words"
        >
          <Sparkles className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words leading-snug">{copy.profile.wardrobeBtn}</span>
        </button>
      </div>

      {/* Layered Diorama Scene */}
      <div
        ref={containerRef}
        data-scene-paused={scenePaused ? 'true' : 'false'}
        className={`relative overflow-hidden rounded-panel border-2 border-ks-border ${
          scenePaused ? 'ks-scene-paused' : ''
        }`}
        style={worldBgStyle}
      >
        <svg
          ref={svgRef}
          viewBox={viewBox}
          className="block h-auto w-full select-none"
          role="img"
          aria-label={
            uiLanguage === 'en'
              ? `Kero sitting on a lily pad with ${companion.blossoms.length} blossoms`
              : `เคโระนั่งอยู่บนใบบัวกลางสระ พร้อมดอกบัว ${companion.blossoms.length} ดอก`
          }
        >
          {/* Distant shoreline bank & hills */}
          <path
            d="M0 108 Q92 84 184 104 T368 98 T540 106 L540 225 L0 225 Z"
            fill="#CFE6B3"
            fillOpacity="0.88"
          />
          <path
            d="M0 124 Q130 104 270 118 T540 114 L540 225 L0 225 Z"
            fill="#C3DF9F"
            fillOpacity="0.6"
          />

          {/* Tablet-wide shoreline accents (visible mainly at >=600px) */}
          <g aria-hidden="true">
            <ellipse cx="42" cy="134" rx="18" ry="6" fill="#DCE6CE" stroke="#B6C6A2" strokeWidth="1.5" />
            <ellipse cx="58" cy="138" rx="9" ry="4" fill="#EEF5E4" stroke="#B6C6A2" strokeWidth="1.2" />
            <ellipse cx="496" cy="136" rx="20" ry="6.5" fill="#DCE6CE" stroke="#B6C6A2" strokeWidth="1.5" />
            <ellipse cx="476" cy="142" rx="10" ry="4" fill="#EEF5E4" stroke="#B6C6A2" strokeWidth="1.2" />
            <path
              d="M52 132 Q48 106 42 88"
              stroke="#77A648"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-2'}
            />
            <path
              d="M490 132 Q495 108 502 90"
              stroke="#77A648"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-1'}
            />
          </g>

          {/* Interactive water basin (tap spawns local ripple; vertical scroll preserved) */}
          <ellipse
            cx="270"
            cy="172"
            rx="212"
            ry="52"
            fill="#A9DCE3"
            stroke="#7FB8C2"
            strokeWidth="2.5"
            data-pond-water="true"
            onClick={handleWaterTap}
            style={{ cursor: reducedMotion ? 'default' : 'pointer', touchAction: 'pan-y pinch-zoom' }}
          />
          <ellipse
            cx="270"
            cy="170"
            rx="176"
            ry="38"
            fill="#BCE7ED"
            fillOpacity="0.65"
            pointerEvents="none"
          />

          {/* Subtle calm distant lily pads */}
          <g aria-hidden="true" pointerEvents="none" opacity="0.72">
            <ellipse cx="192" cy="132" rx="16" ry="5" fill="#82B643" />
            <ellipse cx="348" cy="132" rx="18" ry="5.5" fill="#82B643" />
          </g>

          {/* Ambient landing ripple synced to Kero's idle 1,920 ms bounce */}
          {!reducedMotion && carePose === 'idle' && (
            <ellipse
              cx="270"
              cy="167"
              rx="70"
              ry="20"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              pointerEvents="none"
              className="ks-pond-ambient-ripple"
            />
          )}

          {/* Local tap / watering ripples (capped at MAX_RIPPLES) */}
          {ripples.map((r) => (
            <ellipse
              key={r.id}
              cx={r.x}
              cy={r.y}
              rx={r.rx}
              ry={r.ry}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              pointerEvents="none"
              data-pond-ripple="true"
              className="ks-pond-tap-ripple"
            />
          ))}

          {/* Central lily pad with radial vein cue */}
          <g
            className={!reducedMotion && carePose === 'idle' ? 'ks-pond-pad-bob' : undefined}
            pointerEvents="none"
          >
            <ellipse
              cx="270"
              cy="167"
              rx="72"
              ry="20"
              fill="#7AC143"
              stroke="#558E29"
              strokeWidth="2.5"
            />
            <path d="M270 167 L330 154 L318 178 Z" fill="#A9DCE3" />
            <path
              d="M270 167 L218 164 M270 167 L232 180 M270 167 L270 184 M270 167 L300 180 M270 167 L240 153"
              stroke="#64A334"
              strokeWidth="1.2"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>

          {/* Normalized Kero rig with permanent accessory slots across all 3 poses */}
          <KeroRig
            variant="pond"
            pose={carePose}
            equipped={companion.equipped}
            reducedMotion={reducedMotion}
            paused={scenePaused}
            clipId={clipId}
            transform="translate(270, 166)"
            scale={1.08}
          />

          {/* Saved-sign sprouting seed beside pond */}
          {firstSavedInfo && (
            <g transform="translate(116, 130)" data-pond-seed="true">
              <ellipse cx="0" cy="12" rx="16" ry="6" fill="#82B643" fillOpacity="0.6" />
              <g className={reducedMotion ? undefined : 'ks-reed-sway-2'}>
                <path d="M0 10 Q-2 -2 -10 -5 Q0 -10 2 2" fill="#6E9938" />
                <path d="M0 10 Q3 -3 11 -6 Q2 -12 -1 2" fill="#95C459" />
              </g>
              <circle cx="0" cy="10" r="5" fill="#7C5632" />
            </g>
          )}

          {/* Earned Blossoms — sequential petal unfold ONLY for newly recovered signs */}
          {visibleBlossoms.map((b, idx) => {
            const spot = BLOSSOM_SPOTS[idx];
            const entry = signMap.get(b.signId);
            const label = entry ? getSignPrimaryLabel(entry, b.system) : b.signId;
            const isUnfolding = !reducedMotion && bloomingNowKeys.includes(b.key);
            const isWaterReacting = !reducedMotion && reactingBlossomKey === b.key;

            return (
              <g
                key={b.key}
                transform={`translate(${spot.x}, ${spot.y})`}
                data-pond-blossom={b.key}
                data-blossom-unfolding={isUnfolding ? 'true' : 'false'}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  playTap();
                  onOpenSign(b.signId, b.system);
                }}
              >
                <g className={reducedMotion ? undefined : 'ks-blossom-float'}>
                  <g className={isWaterReacting ? 'ks-blossom-water-react' : undefined}>
                    <ellipse
                      cx="0"
                      cy="6"
                      rx="22"
                      ry="8"
                      fill="#6E9938"
                      stroke="#4D7421"
                      strokeWidth="1.5"
                    />
                    {/* 5 individually pivoted petals unfolding around their base (static position wrapper prevents CSS transform override) */}
                    <g transform="translate(-10, 4) rotate(-42)">
                      <g className={isUnfolding ? 'ks-petal-outer-l' : undefined}>
                        <ellipse cx="0" cy="-6" rx="5.4" ry="8.4" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1.3" />
                      </g>
                    </g>
                    <g transform="translate(10, 4) rotate(42)">
                      <g className={isUnfolding ? 'ks-petal-outer-r' : undefined}>
                        <ellipse cx="0" cy="-6" rx="5.4" ry="8.4" fill="#F5A7AC" stroke="#D67D84" strokeWidth="1.3" />
                      </g>
                    </g>
                    <g transform="translate(-5, 3.5) rotate(-20)">
                      <g className={isUnfolding ? 'ks-petal-mid-l' : undefined}>
                        <ellipse cx="0" cy="-7" rx="5.6" ry="9" fill="#F9C1C5" stroke="#D67D84" strokeWidth="1.3" />
                      </g>
                    </g>
                    <g transform="translate(5, 3.5) rotate(20)">
                      <g className={isUnfolding ? 'ks-petal-mid-r' : undefined}>
                        <ellipse cx="0" cy="-7" rx="5.6" ry="9" fill="#F9C1C5" stroke="#D67D84" strokeWidth="1.3" />
                      </g>
                    </g>
                    <g transform="translate(0, 3.5)">
                      <g className={isUnfolding ? 'ks-petal-center' : undefined}>
                        <ellipse cx="0" cy="-9" rx="6.2" ry="9.6" fill="#FCE8E7" stroke="#D67D84" strokeWidth="1.4" />
                      </g>
                    </g>
                    <circle
                      cx="0"
                      cy="-1.5"
                      r="3.2"
                      fill="#FFE394"
                      stroke="#B68B1E"
                      strokeWidth="0.9"
                      className={isUnfolding ? 'ks-blossom-core-pop' : undefined}
                    />
                  </g>
                  <g className={isUnfolding ? 'ks-blossom-label-reveal' : undefined}>
                    <rect
                      x="-28"
                      y="12"
                      width="56"
                      height="16"
                      rx="8"
                      fill="#FFFDF8"
                      fillOpacity="0.96"
                      stroke="#DCE6CE"
                    />
                    <text
                      x="0"
                      y="23"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#2C3424"
                    >
                      {label.slice(0, 10)}
                    </text>
                  </g>
                </g>
              </g>
            );
          })}

          {/* Watering droplet landing arc */}
          {droplet && !reducedMotion && (
            <g key={droplet.id} transform={`translate(${droplet.x}, ${droplet.y})`} pointerEvents="none">
              <path
                d="M0 -10 C-4 -3 -5 1 0 3 C5 1 4 -3 0 -10 Z"
                fill="#56C1D6"
                stroke="#1E7B8C"
                strokeWidth="1.2"
                className="ks-pond-droplet"
              />
            </g>
          )}

          {/* Foreground reeds */}
          <g pointerEvents="none">
            <path
              d="M84 225 Q90 182 82 148"
              stroke="#5A8C33"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-1'}
            />
            <path
              d="M94 225 Q100 192 106 164"
              stroke="#6E9938"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-2'}
            />
            <path
              d="M446 225 Q440 182 448 148"
              stroke="#5A8C33"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-3'}
            />
            <path
              d="M456 225 Q462 194 468 166"
              stroke="#6E9938"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
              className={reducedMotion ? undefined : 'ks-reed-sway-1'}
            />
          </g>

          {/* Authored resting/gliding dragonfly away from Kero's face & labels */}
          <g
            aria-hidden="true"
            pointerEvents="none"
            className="ks-dragonfly"
            style={
              reducedMotion
                ? { transform: 'translate(446px, 98px) scaleX(-1)' }
                : undefined
            }
          >
            <g className={reducedMotion ? undefined : 'ks-dragonfly-wing'}>
              <ellipse cx="-2" cy="-5" rx="8" ry="2.6" transform="rotate(-18 -2 -5)" fill="#E6F8FA" fillOpacity="0.88" stroke="#5EA9B5" strokeWidth="0.9" />
              <ellipse cx="4" cy="-4.5" rx="6.5" ry="2.2" transform="rotate(-32 4 -4.5)" fill="#E6F8FA" fillOpacity="0.82" stroke="#5EA9B5" strokeWidth="0.8" />
            </g>
            <line x1="-8" y1="0" x2="7" y2="0" stroke="#3B7A85" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="8" cy="0" r="2.6" fill="#56B6C4" stroke="#2D626B" strokeWidth="0.9" />
          </g>
        </svg>
      </div>

      {/* Free Care Controls (No countdowns or penalties) */}
      <div
        ref={careRowRef}
        className={`grid gap-2 ${stackCareButtons ? 'grid-cols-1' : 'grid-cols-2'}`}
      >
        <ActionButton
          variant="secondary"
          className={compactCarePadding ? 'w-full px-[12px] py-[10px]' : 'w-full'}
          onClick={handleFeed}
        >
          <Cookie className="h-[18px] w-[18px] shrink-0 text-ks-reward-ink" aria-hidden="true" />
          <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
            {copy.profile.feedKero}
          </span>
        </ActionButton>
        <ActionButton
          variant="secondary"
          className={compactCarePadding ? 'w-full px-[12px] py-[10px]' : 'w-full'}
          onClick={handleWater}
        >
          <Droplets className="h-[18px] w-[18px] shrink-0 text-ks-primary-depth" aria-hidden="true" />
          <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
            {copy.profile.waterBlossom}
          </span>
        </ActionButton>
      </div>

      <div aria-live="polite">
        {careNote && (
          <p className="rounded-control border border-ks-border bg-ks-primary-soft px-3.5 py-2 text-sm font-semibold text-ks-ink">
            {careNote}
          </p>
        )}
      </div>

      {/* Accessible Pond History & Saved Seeds List */}
      <div className="space-y-3 border-t border-ks-border pt-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ks-ink">
            <Flower2 className="h-4 w-4 text-ks-correction-ink" aria-hidden="true" />
            <span>
              {uiLanguage === 'en'
                ? 'Blossoms (Recovered signs)'
                : 'ดอกบัวคำศัพท์ที่ทบทวนผ่านแล้ว'}
            </span>
          </h3>
          {companion.blossoms.length === 0 ? (
            <p className="mt-1 text-xs font-medium text-ks-ink-secondary">
              {uiLanguage === 'en'
                ? 'Complete a scheduled due review of a missed sign to bloom your first flower.'
                : 'เมื่อกลับมาทบทวนคำที่เคยพลาดตามกำหนดและตอบถูก ดอกบัวคำนั้นจะบานที่นี่'}
            </p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {companion.blossoms.map((b) => {
                const entry = signMap.get(b.signId);
                if (!entry) return null;
                return (
                  <li key={b.key}>
                    <button
                      type="button"
                      onClick={() => onOpenSign(b.signId, b.system)}
                      className="ks-focus-ring inline-flex min-h-[48px] items-center gap-1.5 rounded-control border-2 border-ks-correction-depth bg-ks-correction-soft px-3 py-1.5 text-sm font-bold text-ks-correction-ink hover:bg-ks-correction"
                    >
                      <Flower2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{getSignPrimaryLabel(entry, b.system)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {firstSavedInfo && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2">
            <button
              type="button"
              onClick={() => onOpenSign(firstSavedInfo.entry.id, firstSavedInfo.system)}
              className="ks-focus-ring inline-flex min-h-[48px] min-w-0 max-w-full flex-1 items-center gap-2 rounded-lg px-1 text-left text-sm font-bold text-ks-ink hover:underline"
            >
              <Bookmark className="h-[16px] w-[16px] shrink-0 text-ks-primary-depth" aria-hidden="true" />
              <span className="min-w-0 break-words leading-snug">
                {uiLanguage === 'en'
                  ? `Pond seed: ${getSignPrimaryLabel(firstSavedInfo.entry, firstSavedInfo.system)}`
                  : `เมล็ดริมสระ: ${getSignPrimaryLabel(firstSavedInfo.entry, firstSavedInfo.system)}`}
              </span>
            </button>
            <button
              type="button"
              aria-label={uiLanguage === 'en' ? 'Remove pond seed' : 'เอาเมล็ดคำนี้ออก'}
              onClick={() => {
                playTap();
                onRemoveSavedSign(firstSavedInfo.system, firstSavedInfo.entry.id);
              }}
              className="ks-focus-ring inline-flex min-h-[48px] max-w-full items-center gap-1 rounded-control px-2.5 text-xs font-bold text-ks-ink-secondary hover:bg-ks-border"
            >
              <Trash2 className="h-[14px] w-[14px] shrink-0" aria-hidden="true" />
              <span>{uiLanguage === 'en' ? 'Remove' : 'เอาออก'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
