import React from 'react';
import { FrogEquippedOutfit, FrogMascot, FrogPose } from './FrogMascot';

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

const STICKER_TO_POSE: Record<FrogStickerName, FrogPose> = {
  fire: 'cheer',
  hero: 'determined',
  peace: 'happy',
  'heart-beam': 'cheer',
  sorry: 'calm',
  eat: 'snack',
  drink: 'happy',
  'big-heart': 'cheer',
  ily: 'cheer',
  'pair-heart': 'happy',
  flex: 'determined',
  angel: 'happy',
  blep: 'happy',
  dj: 'cheer',
  laptop: 'reading',
  guitar: 'cheer',
  skate: 'determined',
  mirror: 'reading',
  car: 'determined',
  gym: 'determined',
};

interface FrogStickerProps {
  name: FrogStickerName;
  size?: number;
  alt?: string;
  className?: string;
  /**
   * Default true so lists, buttons, and cards use crisp lightweight SVG
   * without triggering heavy multi-megabyte GIF network storms.
   * Set false only on a single celebratory moment when reducedMotion is false.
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
  preferStatic = true,
  reducedMotion = false,
  decorative = false,
  equipped,
}) => {
  if (preferStatic || reducedMotion) {
    const pose = STICKER_TO_POSE[name] ?? 'happy';
    return (
      <FrogMascot
        pose={pose}
        size={size}
        className={`inline-block shrink-0 ${className}`}
        equipped={equipped}
        decorative={decorative}
        label={alt}
      />
    );
  }

  return (
    <img
      src={`/frogs/${name}.gif`}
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
