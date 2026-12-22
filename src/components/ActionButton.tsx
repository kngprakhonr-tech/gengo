import React from 'react';
import { Loader2 } from 'lucide-react';

export type ActionButtonVariant =
  | 'primary'
  | 'secondary'
  | 'correction'
  | 'reward'
  | 'ghost';

export interface ActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
  size?: 'md' | 'lg' | 'icon';
  busy?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary: 'duo-btn-green font-bold',
  secondary: 'duo-btn-white font-semibold',
  correction: 'duo-btn-pink font-bold',
  reward: 'duo-btn-yellow font-bold',
  ghost:
    'border-2 border-transparent bg-transparent text-ks-ink-secondary hover:bg-ks-surface-subtle active:bg-ks-border font-semibold transition-colors duration-150',
};

const SIZE_CLASSES: Record<'md' | 'lg' | 'icon', string> = {
  md: 'min-h-[52px] min-w-[48px] px-4 py-2.5 text-base leading-6 rounded-control',
  lg: 'min-h-[56px] min-w-[48px] px-5 py-3 text-base leading-6 rounded-control',
  icon: 'min-h-[48px] min-w-[48px] p-2.5 text-base rounded-control',
};

export const ActionButton = React.forwardRef<HTMLButtonElement, ActionButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      busy = false,
      fullWidth = false,
      disabled,
      className = '',
      type = 'button',
      children,
      onClick,
      ...rest
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || busy);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={busy || undefined}
        onClick={(e) => {
          if (isDisabled) {
            e.preventDefault();
            return;
          }
          onClick?.(e);
        }}
        className={`ks-focus-ring inline-flex max-w-full min-w-0 flex-wrap items-center justify-center gap-2 whitespace-normal break-words [overflow-wrap:anywhere] text-center select-none disabled:cursor-not-allowed disabled:opacity-50 ${
          VARIANT_CLASSES[variant]
        } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
        {...rest}
      >
        {busy && (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin"
            aria-hidden="true"
          />
        )}
        {children}
      </button>
    );
  }
);

ActionButton.displayName = 'ActionButton';
