import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  closeLabel?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

let openModalDepth = 0;

function setBackgroundInert(inert: boolean) {
  if (typeof document === 'undefined') return;
  const shell = document.getElementById('ks-app-shell');
  if (shell) {
    (shell as HTMLElement & { inert: boolean }).inert = inert;
  }
}

export function acquireBackgroundInert(): () => void {
  openModalDepth += 1;
  setBackgroundInert(true);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openModalDepth = Math.max(0, openModalDepth - 1);
    if (openModalDepth === 0) {
      setBackgroundInert(false);
    }
  };
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  closeLabel = 'ปิด',
  children,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const releaseInert = acquireBackgroundInert();

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 10);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      releaseInert();
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        window.requestAnimationFrame(() => {
          if (prev.isConnected) prev.focus();
        });
      }
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#182014]/55"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="ks-sheet-enter flex max-h-[88%] w-full flex-col overflow-hidden rounded-t-sheet border-2 border-b-0 border-ks-border bg-ks-surface shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-ks-border px-4 py-3">
          <h2
            id={titleId}
            className="min-w-0 flex-1 break-words text-lg font-bold leading-snug text-ks-ink"
          >
            {title}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="ks-focus-ring flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-control border border-ks-border-control/50 bg-ks-surface-subtle text-ks-ink transition-colors hover:bg-ks-border"
          >
            <X className="h-[20px] w-[20px]" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] [scroll-padding-bottom:32px]">
          {children}
        </div>
      </div>
    </div>,
    document.getElementById('ks-portal-root') ?? document.body
  );
};
