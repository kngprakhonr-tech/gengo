import React, { useEffect, useRef, useState } from 'react';

interface WorldSceneOverlayProps {
  level: number;
  completedNodeIndices: number[];
  recentCompletedIndex: number | null;
  totalNodes: number;
  reducedMotion: boolean;
  paused: boolean;
}

const NODE_Y_FRACS = [0.16, 0.36, 0.56, 0.76];
const NODE_X_OFFSETS = [0, -32, 32, 0];

/**
 * Ambient & completion SVG overlays for the 6 KeroSign worlds.
 * Mounts ONLY inside the expanded world card, pauses when covered/offscreen/hidden,
 * and stops completely under reduced motion.
 */
export const WorldSceneOverlay: React.FC<WorldSceneOverlayProps> = ({
  level,
  completedNodeIndices,
  recentCompletedIndex,
  totalNodes,
  reducedMotion,
  paused,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(true);
  const [docHidden, setDocHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const scenePaused = paused || !inView || docHidden;

  const stopY = (idx: number) => {
    if (totalNodes <= 2) return idx === 0 ? 115 : 240;
    return Math.round((NODE_Y_FRACS[idx] ?? 0.5) * 420);
  };
  const stopX = (idx: number) => {
    if (totalNodes <= 2) return 180 + (idx === 0 ? -24 : 24);
    return 180 + (NODE_X_OFFSETS[idx] ?? 0);
  };

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      data-world-overlay={level}
      data-scene-paused={scenePaused ? 'true' : 'false'}
      className={`pointer-events-none absolute inset-0 z-[1] overflow-hidden ${
        scenePaused ? 'ks-scene-paused' : ''
      }`}
    >
      <svg
        viewBox="0 0 360 420"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        {/* LV 1 · Meadow: swaying grass tufts + buds opening at completed stops */}
        {level === 1 && (
          <g>
            {[
              { x: 48, y: 120, delay: '0s' },
              { x: 308, y: 205, delay: '-1.3s' },
              { x: 56, y: 318, delay: '-2.2s' },
            ].map((t, i) => (
              <g
                key={i}
                transform={`translate(${t.x}, ${t.y})`}
                className={reducedMotion ? undefined : 'ks-world-grass'}
                style={reducedMotion ? undefined : { animationDelay: t.delay }}
              >
                <path d="M0 0 Q-5 -12 -10 -16" stroke="#4D8A2F" strokeWidth="2.6" strokeLinecap="round" fill="none" />
                <path d="M0 0 Q1 -15 2 -20" stroke="#6AA93B" strokeWidth="2.6" strokeLinecap="round" fill="none" />
                <path d="M0 0 Q6 -11 11 -15" stroke="#4D8A2F" strokeWidth="2.6" strokeLinecap="round" fill="none" />
              </g>
            ))}
            {completedNodeIndices.map((idx) => (
              <g
                key={idx}
                transform={`translate(${stopX(idx) + (idx % 2 === 0 ? -52 : 52)}, ${stopY(idx) + 12})`}
                className={!reducedMotion && recentCompletedIndex === idx ? 'ks-world-bud' : undefined}
              >
                <ellipse cx="0" cy="4" rx="8" ry="3" fill="#5D9A32" />
                <ellipse cx="-4" cy="-2" rx="3.4" ry="5" transform="rotate(-24 -4 -2)" fill="#F5A7AC" />
                <ellipse cx="4" cy="-2" rx="3.4" ry="5" transform="rotate(24 4 -2)" fill="#F5A7AC" />
                <ellipse cx="0" cy="-3.5" rx="3.4" ry="5.2" fill="#FFFDF8" />
                <circle cx="0" cy="-1.5" r="1.8" fill="#FFE394" />
              </g>
            ))}
          </g>
        )}

        {/* LV 2 · Desert: wind ribbon behind dune + short sand trail on completion */}
        {level === 2 && (
          <g>
            <path
              d="M24 88 Q105 64 186 82 T342 74"
              stroke="#FFF3C4"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
              opacity={reducedMotion ? 0.35 : undefined}
              className={reducedMotion ? undefined : 'ks-world-wind'}
            />
            <path
              d="M44 268 Q130 248 216 266 T348 256"
              stroke="#FFE7A8"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              opacity={reducedMotion ? 0.3 : undefined}
              className={reducedMotion ? undefined : 'ks-world-wind'}
              style={reducedMotion ? undefined : { animationDelay: '-3.1s' }}
            />
            {completedNodeIndices.map((idx) => (
              <path
                key={idx}
                d={`M${stopX(idx) - 36} ${stopY(idx) + 34} Q${stopX(idx)} ${stopY(idx) + 46} ${stopX(idx) + 36} ${stopY(idx) + 30}`}
                stroke="#FFF7DC"
                strokeWidth="3.2"
                strokeDasharray="6 6"
                strokeLinecap="round"
                fill="none"
                className={!reducedMotion && recentCompletedIndex === idx ? 'ks-world-trail' : undefined}
              />
            ))}
          </g>
        )}

        {/* LV 3 · Ocean: bubbles rising away from text + wave reaching next stop */}
        {level === 3 && (
          <g>
            {[
              { x: 40, y: 170, r: 5, delay: '0s' },
              { x: 56, y: 270, r: 4, delay: '-1.8s' },
              { x: 316, y: 150, r: 5.5, delay: '-0.9s' },
              { x: 304, y: 310, r: 4, delay: '-2.6s' },
            ].map((b, i) => (
              <circle
                key={i}
                cx={b.x}
                cy={b.y}
                r={b.r}
                fill="#E8FCFF"
                fillOpacity="0.45"
                stroke="#FFFFFF"
                strokeWidth="1.2"
                className={reducedMotion ? undefined : 'ks-world-bubble'}
                style={reducedMotion ? undefined : { animationDelay: b.delay }}
              />
            ))}
            {completedNodeIndices.map((idx) => (
              <path
                key={idx}
                d={`M${stopX(idx) - 52} ${stopY(idx) + 32} Q${stopX(idx) - 24} ${stopY(idx) + 22} ${stopX(idx)} ${stopY(idx) + 32} T${stopX(idx) + 52} ${stopY(idx) + 32}`}
                stroke="#D9FAFF"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
                opacity="0.72"
                className={!reducedMotion && recentCompletedIndex === idx ? 'ks-world-wave' : undefined}
              />
            ))}
          </g>
        )}

        {/* LV 4 · Snow: sparse distant flakes + footprint pair marking progress */}
        {level === 4 && (
          <g>
            {[
              { x: 46, y: 60, r: 3, delay: '0s' },
              { x: 304, y: 92, r: 2.6, delay: '-1.4s' },
              { x: 64, y: 210, r: 2.8, delay: '-2.8s' },
              { x: 318, y: 248, r: 3.2, delay: '-0.7s' },
              { x: 40, y: 330, r: 2.4, delay: '-3.5s' },
              { x: 296, y: 344, r: 2.8, delay: '-4.2s' },
            ].map((f, i) => (
              <circle
                key={i}
                cx={f.x}
                cy={f.y}
                r={f.r}
                fill="#FFFFFF"
                fillOpacity="0.82"
                className={reducedMotion ? undefined : 'ks-world-snow'}
                style={reducedMotion ? undefined : { animationDelay: f.delay }}
              />
            ))}
            {completedNodeIndices.map((idx) => (
              <g
                key={idx}
                transform={`translate(${stopX(idx) + (idx % 2 === 0 ? 50 : -50)}, ${stopY(idx) + 18})`}
                opacity="0.78"
              >
                <ellipse cx="-5" cy="0" rx="3.4" ry="5.5" transform="rotate(-14 -5 0)" fill="#4D7E96" fillOpacity="0.45" />
                <ellipse cx="6" cy="8" rx="3.4" ry="5.5" transform="rotate(14 6 8)" fill="#4D7E96" fillOpacity="0.45" />
              </g>
            ))}
          </g>
        )}

        {/* LV 5 · Night: drifting fireflies + constellation stars joining on completion */}
        {level === 5 && (
          <g>
            {[
              { x: 48, y: 112, delay: '0s' },
              { x: 310, y: 148, delay: '-1.6s' },
              { x: 60, y: 292, delay: '-2.9s' },
              { x: 302, y: 320, delay: '-0.8s' },
            ].map((f, i) => (
              <circle
                key={i}
                cx={f.x}
                cy={f.y}
                r="3.2"
                fill="#FFE394"
                className={reducedMotion ? undefined : 'ks-world-firefly'}
                style={reducedMotion ? undefined : { animationDelay: f.delay }}
              />
            ))}
            {completedNodeIndices.length > 1 && (
              <polyline
                points={completedNodeIndices
                  .slice()
                  .sort((a, b) => a - b)
                  .map((idx) => `${stopX(idx) - 52},${stopY(idx) - 10}`)
                  .join(' ')}
                fill="none"
                stroke="#FFE394"
                strokeOpacity="0.55"
                strokeWidth="1.6"
                strokeDasharray="4 4"
              />
            )}
            {completedNodeIndices.map((idx) => (
              <g
                key={idx}
                transform={`translate(${stopX(idx) - 52}, ${stopY(idx) - 10})`}
                className={!reducedMotion && recentCompletedIndex === idx ? 'ks-world-star' : undefined}
              >
                <path
                  d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z"
                  fill="#FFE394"
                />
              </g>
            ))}
          </g>
        )}

        {/* LV 6 · Sunset: drifting cloud shadow + warm light on next stop */}
        {level === 6 && (
          <g>
            <ellipse
              cx="180"
              cy="64"
              rx="105"
              ry="20"
              fill="#4F3173"
              fillOpacity="0.16"
              className={reducedMotion ? undefined : 'ks-world-cloud'}
            />
            {completedNodeIndices.map((idx) => (
              <circle
                key={idx}
                cx={stopX(idx)}
                cy={stopY(idx) + 34}
                r="46"
                fill="#FFE394"
                fillOpacity="0.22"
                className={!reducedMotion && recentCompletedIndex === idx ? 'ks-world-light' : undefined}
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};
