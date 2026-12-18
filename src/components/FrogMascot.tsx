import React from 'react';

export type FrogMood = 'happy' | 'cheer' | 'determined' | 'reading';
export type FrogPose = 'calm' | 'happy' | 'cheer' | 'determined' | 'reading' | 'hop' | 'snack';

export interface FrogEquippedOutfit {
  headwear?: string | null;
  scarf?: string | null;
  pin?: string | null;
}

interface FrogMascotProps {
  mood?: FrogMood;
  pose?: FrogPose;
  size?: number;
  x?: number;
  y?: number;
  className?: string;
  equipped?: FrogEquippedOutfit;
  decorative?: boolean;
  label?: string;
}

/**
 * KeroSign Frog Mascot SVG rig preserving original silhouette & palette
 * with anchored accessory coordinates and contact shadow.
 */
export const FrogMascot: React.FC<FrogMascotProps> = ({
  mood = 'determined',
  pose,
  size = 88,
  x,
  y,
  className = '',
  equipped,
  decorative = false,
  label = 'เคโระ น้องกบคู่ใจ',
}) => {
  const activePose: FrogPose = pose ?? mood;
  const isHop = activePose === 'hop';
  const isCheer = activePose === 'cheer' || isHop;
  const bodyShift = isHop ? 'translate(0, -6)' : 'translate(0, 0)';

  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 160 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
    >
      {/* Contact ground shadow (shrinks when hopping, spreads at rest) */}
      <ellipse
        cx="80"
        cy="145"
        rx={isHop ? 30 : 44}
        ry={isHop ? 4.5 : 6.5}
        fill="#2C3424"
        fillOpacity={isHop ? 0.14 : 0.18}
      />

      <g transform={bodyShift}>
        {/* Back Legs */}
        <ellipse cx="38" cy="116" rx="18" ry="22" fill="#82B643" />
        <ellipse cx="122" cy="116" rx="18" ry="22" fill="#82B643" />
        <circle cx="29" cy="108" r="4" fill="#689831" />
        <circle cx="131" cy="108" r="4" fill="#689831" />

        {/* Main Chubby Body + Soft Shade */}
        <ellipse cx="80" cy="106" rx="46" ry="34" fill="#A5D65A" />
        <path
          d="M36 112C40 128 58 140 80 140C102 140 120 128 124 112C116 124 100 132 80 132C60 132 44 124 36 112Z"
          fill="#8EC348"
        />

        {/* Soft Cream Yellow Belly */}
        <ellipse cx="80" cy="112" rx="31" ry="23" fill="#FFF3C4" />

        {/* Front Arms */}
        <ellipse
          cx="46"
          cy="118"
          rx="11"
          ry="18"
          transform={
            isCheer
              ? 'rotate(-35 46 118)'
              : activePose === 'snack'
                ? 'rotate(-20 46 112)'
                : 'rotate(12 46 118)'
          }
          fill="#95C459"
        />
        <ellipse
          cx="114"
          cy="118"
          rx="11"
          ry="18"
          transform={
            isCheer
              ? 'rotate(35 114 118)'
              : activePose === 'snack'
                ? 'rotate(20 114 112)'
                : 'rotate(-12 114 118)'
          }
          fill="#95C459"
        />

        {/* Head & Eye Bumps */}
        <ellipse cx="80" cy="64" rx="52" ry="38" fill="#A5D65A" />
        <circle cx="48" cy="36" r="19" fill="#A5D65A" />
        <circle cx="112" cy="36" r="19" fill="#A5D65A" />
        {/* Soft top highlight */}
        <ellipse cx="80" cy="40" rx="22" ry="6" fill="#BDE779" fillOpacity="0.55" />

        {/* Rosy Cheeks */}
        <ellipse cx="39" cy="73" rx="11" ry="8" fill="#FCE8E7" />
        <ellipse cx="121" cy="73" rx="11" ry="8" fill="#FCE8E7" />
        <ellipse cx="39" cy="73" rx="7" ry="5" fill="#F5A7AC" fillOpacity="0.65" />
        <ellipse cx="121" cy="73" rx="7" ry="5" fill="#F5A7AC" fillOpacity="0.65" />

        {/* Eyes */}
        <circle cx="54" cy="57" r="10.5" fill="#462A1B" />
        <circle cx="106" cy="57" r="10.5" fill="#462A1B" />
        <circle cx="51" cy="53" r="3.5" fill="#FFFFFF" />
        <circle cx="103" cy="53" r="3.5" fill="#FFFFFF" />
        <circle cx="57" cy="61" r="1.6" fill="#FFFFFF" />
        <circle cx="109" cy="61" r="1.6" fill="#FFFFFF" />

        {/* Eyebrows */}
        {activePose === 'determined' && (
          <>
            <path d="M46 42 L61 48" stroke="#462A1B" strokeWidth="4" strokeLinecap="round" />
            <path d="M114 42 L99 48" stroke="#462A1B" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        {(isCheer || activePose === 'happy') && (
          <>
            <path
              d="M45 43 Q54 37 62 43"
              stroke="#462A1B"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M98 43 Q106 37 115 43"
              stroke="#462A1B"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Mouth ":3" or Snack Smile */}
        {activePose === 'snack' ? (
          <path
            d="M68 68 Q74 75 80 69 Q86 75 92 68 Q80 80 68 68 Z"
            fill="#F5A7AC"
            stroke="#462A1B"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M68 68 Q74 75 80 68 Q86 75 92 68"
            stroke="#462A1B"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}

        {/* Reading prop */}
        {activePose === 'reading' && (
          <g transform="translate(56, 102)">
            <rect
              x="0"
              y="0"
              width="48"
              height="28"
              rx="6"
              fill="#F5A7AC"
              stroke="#D97C83"
              strokeWidth="2.5"
            />
            <line x1="24" y1="2" x2="24" y2="26" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>
        )}

        {/* Snack prop */}
        {activePose === 'snack' && (
          <g transform="translate(82, 82)">
            <ellipse cx="14" cy="10" rx="12" ry="8" fill="#6E9938" />
            <path d="M5 10 Q14 5 23 10" stroke="#FDE8A6" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {/* Neck Anchor: Scarf Slot (80, 91) */}
        {equipped?.scarf === 'pink-scarf' && (
          <g id="anchor-scarf">
            <path
              d="M42 86 Q80 100 118 86 Q120 97 80 105 Q40 97 42 86 Z"
              fill="#F5A7AC"
              stroke="#D67D84"
              strokeWidth="2.5"
            />
            <path
              d="M90 97 L106 119 L93 123 L82 101 Z"
              fill="#F5A7AC"
              stroke="#D67D84"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </g>
        )}
        {equipped?.scarf === 'leaf-scarf' && (
          <g id="anchor-scarf">
            <path
              d="M43 87 Q80 99 117 87 Q118 96 80 103 Q42 96 43 87 Z"
              fill="#6E9938"
              stroke="#46681F"
              strokeWidth="2.2"
            />
            <ellipse cx="94" cy="109" rx="9" ry="13" transform="rotate(-18 94 109)" fill="#95C459" stroke="#46681F" strokeWidth="2" />
          </g>
        )}

        {/* Body Anchor: Pin Slot (102, 112) */}
        {equipped?.pin === 'leaf-pin' && (
          <g id="anchor-pin" transform="translate(102, 112)">
            <circle cx="0" cy="0" r="8" fill="#FFFDF8" stroke="#6E9938" strokeWidth="2" />
            <path
              d="M-4 3 C-4 -3 3 -5 4 -4 C5 1 2 4 -4 3 Z"
              fill="#6E9938"
            />
          </g>
        )}
        {equipped?.pin === 'star-pin' && (
          <g id="anchor-pin" transform="translate(102, 112)">
            <circle cx="0" cy="0" r="8.5" fill="#FFE394" stroke="#B68B1E" strokeWidth="2" />
            <path
              d="M0 -5 L1.6 -1.5 L5.2 -1 L2.5 1.5 L3.2 5 L0 3.2 L-3.2 5 L-2.5 1.5 L-5.2 -1 L-1.6 -1.5 Z"
              fill="#4A3406"
            />
          </g>
        )}

        {/* Head Anchor: Headwear Slot (80, 26) */}
        {equipped?.headwear === 'hat-lily' && (
          <g id="anchor-headwear" transform="translate(80, 27)">
            <ellipse cx="0" cy="3" rx="22" ry="7" fill="#6E9938" stroke="#46681F" strokeWidth="2" />
            <path d="M0 3 L12 -2 L4 6 Z" fill="#FFFDF8" />
          </g>
        )}
        {equipped?.headwear === 'hat-sun' && (
          <g id="anchor-headwear" transform="translate(80, 25)">
            <ellipse cx="0" cy="6" rx="30" ry="7" fill="#FFE394" stroke="#B68B1E" strokeWidth="2" />
            <path d="M-16 5 C-15 -7 15 -7 16 5 Z" fill="#FDE8A6" stroke="#B68B1E" strokeWidth="2" />
            <path d="M-15 2 Q0 5 15 2" stroke="#F5A7AC" strokeWidth="3.5" fill="none" />
          </g>
        )}
        {equipped?.headwear === 'hat-lotus' && (
          <g id="anchor-headwear" transform="translate(80, 25)">
            <path d="M-12 6 C-15 -5 -5 -8 0 2 C5 -8 15 -5 12 6 Z" fill="#F5A7AC" stroke="#C55C65" strokeWidth="2" />
            <path d="M-6 6 C-6 -8 6 -8 6 6 Z" fill="#FCE8E7" stroke="#C55C65" strokeWidth="2" />
          </g>
        )}
      </g>
    </svg>
  );
};
