import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { KERO_LOOP_MS, KERO_POSES, KeroPoseId } from '../data/keroRigData';
import { syncAnimationGroup } from '../utils/animSync';
import type { FrogEquippedOutfit } from './FrogMascot';

export interface KeroRigProps {
  variant: 'pond' | 'wardrobe';
  pose: KeroPoseId;
  equipped: FrogEquippedOutfit;
  reducedMotion: boolean;
  paused?: boolean;
  showShadow?: boolean;
  clipId: string;
  /** Optional SVG group transform, e.g. `translate(270, 166)` */
  transform?: string;
  /** Optional scale multiplier relative to normalized 54-unit body height */
  scale?: number;
}

const renderScarfArt = (scarfId?: string | null) => {
  if (scarfId === 'pink-scarf') {
    return (
      <>
        <path
          d="M-19 0 Q0 8.5 19 0 Q20.5 6.5 0 11.5 Q-20.5 6.5 -19 0 Z"
          fill="#F5A7AC"
          stroke="#D67D84"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M7 5.5 L15 17.5 L7.5 20 L2 7.5 Z"
          fill="#F5A7AC"
          stroke="#D67D84"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M-12 2.5 Q0 7 12 2.5"
          stroke="#FCE8E7"
          strokeWidth="1.3"
          strokeLinecap="round"
          fill="none"
        />
      </>
    );
  }
  if (scarfId === 'leaf-scarf') {
    return (
      <>
        <path
          d="M-18.5 0 Q0 7.5 18.5 0 Q19.5 5.5 0 10.5 Q-19.5 5.5 -18.5 0 Z"
          fill="#6E9938"
          stroke="#46681F"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <ellipse
          cx="10"
          cy="13"
          rx="4.8"
          ry="7"
          transform="rotate(-18 10 13)"
          fill="#95C459"
          stroke="#46681F"
          strokeWidth="1.7"
        />
        <path
          d="M10 8 L10 17.5"
          stroke="#46681F"
          strokeWidth="1.2"
          strokeLinecap="round"
          transform="rotate(-18 10 13)"
        />
      </>
    );
  }
  return null;
};

const renderPinArt = (pinId?: string | null) => {
  if (pinId === 'leaf-pin') {
    return (
      <>
        <circle cx="0" cy="0" r="6.8" fill="#FFFDF8" stroke="#6E9938" strokeWidth="1.8" />
        <path d="M-3.4 2.5 C-3.4 -2.5 2.5 -4.2 3.4 -3.4 C4.2 0.9 1.7 3.4 -3.4 2.5 Z" fill="#6E9938" />
      </>
    );
  }
  if (pinId === 'star-pin') {
    return (
      <>
        <circle cx="0" cy="0" r="7.2" fill="#FFE394" stroke="#B68B1E" strokeWidth="1.8" />
        <path
          d="M0 -4.2 L1.3 -1.2 L4.4 -0.8 L2.1 1.3 L2.7 4.2 L0 2.7 L-2.7 4.2 L-2.1 1.3 L-4.4 -0.8 L-1.3 -1.2 Z"
          fill="#4A3406"
        />
      </>
    );
  }
  return null;
};

const renderHeadwearArt = (headwearId?: string | null) => {
  if (headwearId === 'hat-lily') {
    return (
      <>
        <ellipse cx="0" cy="1.5" rx="17" ry="5.5" fill="#6E9938" stroke="#46681F" strokeWidth="1.8" />
        <path d="M-10 0 Q0 -1.5 10 0" stroke="#95C459" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        <path d="M0 1.5 L9.5 -3 L3.2 4.8 Z" fill="#FFFDF8" />
      </>
    );
  }
  if (headwearId === 'hat-sun') {
    return (
      <>
        <ellipse cx="0" cy="2.5" rx="22.5" ry="5.6" fill="#FFE394" stroke="#B68B1E" strokeWidth="1.8" />
        <path d="M-12 1.8 C-11.2 -7.5 11.2 -7.5 12 1.8 Z" fill="#FDE8A6" stroke="#B68B1E" strokeWidth="1.8" />
        <path d="M-11.2 -1 Q0 2.2 11.2 -1" stroke="#F5A7AC" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      </>
    );
  }
  if (headwearId === 'hat-lotus') {
    return (
      <>
        <path
          d="M-11 3 C-14 -6 -4.5 -9 0 0 C4.5 -9 14 -6 11 3 Z"
          fill="#F5A7AC"
          stroke="#C55C65"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M-5.5 3 C-5.5 -8.5 5.5 -8.5 5.5 3 Z"
          fill="#FCE8E7"
          stroke="#C55C65"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="0.5" r="2.2" fill="#FFE394" />
      </>
    );
  }
  return null;
};

/**
 * Shared Kero rig with permanent animated slot wrappers.
 * Swapping headwear, scarf, or pin updates ONLY the inner artwork — the animated
 * slot `<g>` wrappers never unmount or restart, guaranteeing 0 ms phase drift.
 */
export const KeroRig: React.FC<KeroRigProps> = ({
  variant,
  pose,
  equipped,
  reducedMotion,
  paused = false,
  showShadow = true,
  clipId,
  transform,
  scale = 1,
}) => {
  const rigRef = useRef<SVGGElement | null>(null);
  const spec = KERO_POSES[pose];
  const prevPoseRef = useRef<KeroPoseId>(pose);
  const prevPausedRef = useRef<boolean>(paused);

  // Synchronize all 1,920 ms linked animations whenever pose, motion mode, or pause flips.
  useLayoutEffect(() => {
    if (reducedMotion || paused) {
      prevPoseRef.current = pose;
      prevPausedRef.current = paused;
      return;
    }
    const poseChanged = prevPoseRef.current !== pose;
    const resumedFromPause = prevPausedRef.current && !paused;
    prevPoseRef.current = pose;
    prevPausedRef.current = paused;

    const raf = window.requestAnimationFrame(() => {
      syncAnimationGroup(rigRef.current, {
        periodMs: KERO_LOOP_MS,
        resetToZero: poseChanged && !resumedFromPause,
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pose, reducedMotion, paused]);

  // Re-lock phase when returning from a background/hidden tab
  useEffect(() => {
    if (reducedMotion || paused || typeof document === 'undefined') return;
    const onVisibility = () => {
      if (!document.hidden) {
        syncAnimationGroup(rigRef.current, { periodMs: KERO_LOOP_MS });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [reducedMotion, paused]);

  const spriteClass =
    !reducedMotion
      ? `ks-kero-sprite-track ks-kero-sprite-${variant} ks-kero-anim-sprite-${pose}`
      : '';
  const hatClass = !reducedMotion ? `ks-kero-hat-${variant} ks-kero-anim-hat-${pose}` : '';
  const scarfClass = !reducedMotion ? `ks-kero-scarf-${variant} ks-kero-anim-scarf-${pose}` : '';
  const pinClass = !reducedMotion ? `ks-kero-pin-${variant} ks-kero-anim-pin-${pose}` : '';
  const shadowClass = !reducedMotion ? `ks-kero-shadow-${variant} ks-kero-anim-shadow-${pose}` : '';

  const groupTransform =
    scale === 1
      ? transform
      : transform
        ? `${transform} scale(${scale})`
        : `scale(${scale})`;

  return (
    <g
      ref={rigRef}
      transform={groupTransform}
      data-kero-rig={variant}
      data-kero-pose={pose}
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={spec.clip.x}
            y={spec.clip.y}
            width={spec.clip.width}
            height={spec.clip.height}
          />
        </clipPath>
      </defs>

      {/* Contact shadow (permanent slot wrapper) */}
      {showShadow && (
        <g data-kero-slot="shadow" transform={`translate(${spec.anchors.shadow.x}, ${spec.anchors.shadow.y})`}>
          <ellipse
            cx={0}
            cy={0}
            rx={spec.anchors.shadow.rx}
            ry={spec.anchors.shadow.ry}
            fill="#2C3424"
            fillOpacity={0.17}
            className={shadowClass || undefined}
          />
        </g>
      )}

      {/* Body sprite / reduced-motion static frame */}
      <g data-kero-slot="body" clipPath={`url(#${clipId})`}>
        {!reducedMotion ? (
          <g className={spriteClass}>
            <image
              href={spec.sheetUrl}
              x={spec.imgX}
              y={spec.imgY}
              width={spec.renderSize * spec.frameCount}
              height={spec.renderSize}
              data-kero-sprite-image="true"
            />
          </g>
        ) : (
          <image
            href={spec.staticUrl}
            x={spec.imgX}
            y={spec.imgY}
            width={spec.renderSize}
            height={spec.renderSize}
            preserveAspectRatio="xMidYMid meet"
            data-kero-static-image="true"
          />
        )}
      </g>

      {/* Scarf slot — permanent animated wrapper; only inner art swaps */}
      <g
        data-kero-slot="scarf"
        transform={`translate(${spec.anchors.neck.x}, ${spec.anchors.neck.y})`}
      >
        <g className={scarfClass || undefined} data-kero-slot-anim="scarf">
          <g transform={`scale(${spec.scarfScale})`}>
            {renderScarfArt(equipped.scarf)}
          </g>
        </g>
      </g>

      {/* Pin slot — permanent animated wrapper; only inner art swaps */}
      <g
        data-kero-slot="pin"
        transform={`translate(${spec.anchors.pin.x}, ${spec.anchors.pin.y})`}
      >
        <g className={pinClass || undefined} data-kero-slot-anim="pin">
          {renderPinArt(equipped.pin)}
        </g>
      </g>

      {/* Headwear slot — permanent animated wrapper; only inner art swaps */}
      <g
        data-kero-slot="headwear"
        transform={`translate(${spec.anchors.head.x}, ${spec.anchors.head.y})`}
      >
        <g className={hatClass || undefined} data-kero-slot-anim="headwear">
          <g transform={`scale(${spec.headScale})`}>
            {renderHeadwearArt(equipped.headwear)}
          </g>
        </g>
      </g>
    </g>
  );
};
