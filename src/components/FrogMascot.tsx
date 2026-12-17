import React from 'react';

interface FrogMascotProps {
  mood?: 'happy' | 'cheer' | 'determined' | 'reading';
  size?: number;
  className?: string;
}

/**
 * Cute Chubby Frog Mascot inspired by the user's reference image
 * Palette: Frog Green (#95C459 / #A5D65A), Cream Belly (#FDE8A6), Blush Pink (#F5A7AC)
 */
export const FrogMascot: React.FC<FrogMascotProps> = ({
  mood = 'determined',
  size = 88,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="น้องกบมาสคอต"
    >
      {/* Back Legs */}
      <ellipse cx="38" cy="116" rx="18" ry="22" fill="#82B643" />
      <ellipse cx="122" cy="116" rx="18" ry="22" fill="#82B643" />
      {/* Cute leg spots */}
      <circle cx="29" cy="108" r="4" fill="#689831" />
      <circle cx="131" cy="108" r="4" fill="#689831" />

      {/* Main Chubby Body */}
      <ellipse cx="80" cy="106" rx="46" ry="34" fill="#A5D65A" />

      {/* Soft Cream Yellow Belly */}
      <ellipse cx="80" cy="112" rx="31" ry="23" fill="#FFF3C4" />

      {/* Front Arms */}
      <ellipse
        cx="46"
        cy="118"
        rx="11"
        ry="18"
        transform={mood === 'cheer' ? 'rotate(-35 46 118)' : 'rotate(12 46 118)'}
        fill="#95C459"
      />
      <ellipse
        cx="114"
        cy="118"
        rx="11"
        ry="18"
        transform={mood === 'cheer' ? 'rotate(35 114 118)' : 'rotate(-12 114 118)'}
        fill="#95C459"
      />

      {/* Head */}
      <ellipse cx="80" cy="64" rx="52" ry="38" fill="#A5D65A" />

      {/* Frog Eye Bumps */}
      <circle cx="48" cy="36" r="19" fill="#A5D65A" />
      <circle cx="112" cy="36" r="19" fill="#A5D65A" />

      {/* Cute Rosy / Cream Cheeks */}
      <ellipse cx="39" cy="73" rx="11" ry="8" fill="#FCE8E7" />
      <ellipse cx="121" cy="73" rx="11" ry="8" fill="#FCE8E7" />
      <ellipse cx="39" cy="73" rx="7" ry="5" fill="#F5A7AC" fillOpacity="0.65" />
      <ellipse cx="121" cy="73" rx="7" ry="5" fill="#F5A7AC" fillOpacity="0.65" />

      {/* Eyes */}
      <circle cx="54" cy="57" r="10.5" fill="#462A1B" />
      <circle cx="106" cy="57" r="10.5" fill="#462A1B" />
      {/* Eye Sparkles */}
      <circle cx="51" cy="53" r="3.5" fill="#FFFFFF" />
      <circle cx="103" cy="53" r="3.5" fill="#FFFFFF" />
      <circle cx="57" cy="61" r="1.6" fill="#FFFFFF" />
      <circle cx="109" cy="61" r="1.6" fill="#FFFFFF" />

      {/* Expressive Cute Eyebrows (determined like reference image!) */}
      {mood === 'determined' && (
        <>
          <path
            d="M46 42 L61 48"
            stroke="#462A1B"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M114 42 L99 48"
            stroke="#462A1B"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      )}
      {mood === 'cheer' && (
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

      {/* Cute Cat-like Frog Smile ":3" */}
      <path
        d="M68 68 Q74 75 80 68 Q86 75 92 68"
        stroke="#462A1B"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Optional Mini Book for reading mood */}
      {mood === 'reading' && (
        <g transform="translate(56, 102)">
          <rect x="0" y="0" width="48" height="28" rx="6" fill="#F5A7AC" stroke="#D97C83" strokeWidth="2.5" />
          <line x1="24" y1="2" x2="24" y2="26" stroke="#FFFFFF" strokeWidth="2.5" />
        </g>
      )}
    </svg>
  );
};
