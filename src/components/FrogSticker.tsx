import React from 'react';
import type { FrogEquippedOutfit } from './FrogMascot';

export type FrogStickerName =
  | 'fire'
  | 'hero'
  | 'peace'
  | 'heart-beam'
  | 'sorry'
  | 'eat'
  | 'drink'
  | 'big-heart'
  | 'ily'
  | 'pair-heart'
  | 'flex'
  | 'angel'
  | 'blep'
  | 'dj'
  | 'laptop'
  | 'guitar'
  | 'skate'
  | 'mirror'
  | 'car'
  | 'gym';

interface FrogStickerProps {
  name: FrogStickerName;
  size?: number;
  alt?: string;
  className?: string;
  /**
   * Default false so UI shows the real 24-frame animated frog GIF.
   * Set true for dense picker grids/unselected map nodes to serve lightweight static WebP stills.
   */
  preferStatic?: boolean;
  reducedMotion?: boolean;
  decorative?: boolean;
  equipped?: FrogEquippedOutfit;
}

export const FrogSticker: React.FC<FrogStickerProps> = ({
  name,
  size = 44,
  alt = 'น้องกบเคโระ',
  className = '',
  preferStatic = false,
  reducedMotion = false,
  decorative = false,
}) => {
  const src = preferStatic || reducedMotion ? `/frogs/static/${name}.webp` : `/frogs/${name}.gif`;

  return (
    <img
      src={src}
      alt={decorative ? '' : alt}
      aria-hidden={decorative ? true : undefined}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
    />
  );
};
