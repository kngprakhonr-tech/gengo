import React from 'react';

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
}

export const FrogSticker: React.FC<FrogStickerProps> = ({
  name,
  size = 44,
  alt = 'น้องกบ',
  className = '',
}) => {
  return (
    <img
      src={`/frogs/${name}.gif`}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
    />
  );
};
