import React from 'react';
import { AlertTriangle, BookOpen, Camera, Home, RotateCcw, User } from 'lucide-react';
import { UiLanguage } from '../types/sign';
import { getUiCopy } from '../utils/i18n';

export type AppDestination = 'learn' | 'camera' | 'dictionary' | 'profile';

export interface StorageWarningBannerState {
  kind: 'conflict' | 'quota' | 'denied' | 'future-schema' | 'malformed';
  message: string;
}

interface AppShellProps {
  activeTab: AppDestination;
  onSelectTab: (tab: AppDestination) => void;
  navDirection?: 'forward' | 'backward' | 'none';
  uiLanguage: UiLanguage;
  immersiveMode?: boolean;
  reducedMotion?: boolean;
  storageWarning?: boolean;
  storageBanner?: StorageWarningBannerState | null;
  onRetryStorage?: () => void;
  onResolveStorageConflict?: (choice: 'load-saved' | 'keep-session' | 'stay-memory') => void;
  statusMessage?: string | null;
  mainRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  navDirection = 'none',
  uiLanguage,
  immersiveMode = false,
  reducedMotion = false,
  storageWarning = false,
  storageBanner = null,
  onRetryStorage,
  onResolveStorageConflict,
  statusMessage = null,
  mainRef,
  children,
}) => {
  const copy = getUiCopy(uiLanguage);
  const isEn = uiLanguage === 'en';
  const showBanner = Boolean(storageBanner || storageWarning);
  const bannerMessage = storageBanner?.message ?? copy.common.storageWarning;

  const navItems: {
    id: AppDestination;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'learn', label: copy.nav.learn, icon: Home },
    { id: 'camera', label: copy.nav.practice, icon: Camera },
    { id: 'dictionary', label: copy.nav.dictionary, icon: BookOpen },
    { id: 'profile', label: copy.nav.profile, icon: User },
  ];

  return (
    <div
      id="ks-app-shell"
      className="flex h-full w-full flex-col overflow-hidden bg-ks-canvas text-ks-ink"
    >
      <a
        href="#ks-main-content"
        className="ks-focus-ring sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-ks-surface focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-ks-ink focus:shadow-lg"
      >
        {copy.nav.skipToMain}
      </a>

      {/* Adaptive bottom navigation locked inside mobile app frame */}
      {!immersiveMode && (
        <nav
          aria-label={copy.nav.primaryNavLabel}
          className="order-2 shrink-0 border-t-2 border-ks-border bg-ks-surface px-[4px] pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))]"
        >
          <div className="mx-auto grid w-full grid-cols-4 gap-[4px]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                  className={`ks-focus-ring flex min-h-[52px] w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-control px-[2px] py-1.5 transition-colors duration-150 ${
                    active
                      ? 'border-2 border-ks-primary-depth bg-ks-primary-soft text-ks-ink font-bold'
                      : 'border-2 border-transparent text-ks-ink-secondary hover:bg-ks-surface-subtle font-semibold'
                  }`}
                >
                  <Icon
                    className={`h-[20px] w-[20px] shrink-0 ${
                      active ? 'text-ks-primary-depth' : 'text-ks-ink-secondary'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="max-w-full text-center text-xs leading-tight break-words [overflow-wrap:anywhere]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Primary content column: single scroll owner inside views */}
      <div className="order-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {showBanner && (
          <div
            role="status"
            data-storage-warning={storageBanner?.kind ?? 'generic'}
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-ks-correction-depth bg-ks-correction-soft px-3 py-2 text-xs font-semibold text-ks-correction-ink"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle className="mt-0.5 h-[16px] w-[16px] shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words leading-snug">{bannerMessage}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {storageBanner?.kind === 'conflict' && onResolveStorageConflict ? (
                <>
                  <button
                    type="button"
                    onClick={() => onResolveStorageConflict('load-saved')}
                    className="ks-focus-ring inline-flex min-h-[44px] items-center rounded-control border-2 border-ks-correction-depth bg-white px-2.5 py-1 text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
                  >
                    {isEn ? 'Use saved data' : 'ใช้ข้อมูลที่บันทึกไว้'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveStorageConflict('keep-session')}
                    className="ks-focus-ring inline-flex min-h-[44px] items-center rounded-control border-2 border-ks-primary-depth bg-ks-primary px-2.5 py-1 text-xs font-bold text-ks-primary-ink hover:bg-ks-primary-hover"
                  >
                    {isEn ? 'Keep this session' : 'เก็บข้อมูลรอบนี้'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveStorageConflict('stay-memory')}
                    className="ks-focus-ring inline-flex min-h-[44px] items-center rounded-control border border-ks-correction-depth bg-ks-correction-soft px-2.5 py-1 text-xs font-bold text-ks-correction-ink hover:bg-white/70"
                  >
                    {isEn ? 'Stay temporary' : 'ใช้ชั่วคราวต่อ'}
                  </button>
                </>
              ) : (
                onRetryStorage && (
                  <button
                    type="button"
                    onClick={onRetryStorage}
                    className="ks-focus-ring inline-flex min-h-[44px] items-center gap-1 rounded-control border-2 border-ks-correction-depth bg-white px-2.5 py-1 text-xs font-bold text-ks-ink hover:bg-ks-surface-subtle"
                  >
                    <RotateCcw className="h-[14px] w-[14px] shrink-0" aria-hidden="true" />
                    <span>{copy.common.retry}</span>
                  </button>
                )
              )}
            </div>
          </div>
        )}

        <main
          ref={mainRef}
          id="ks-main-content"
          tabIndex={-1}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain focus:outline-none [scroll-padding-bottom:calc(120px+env(safe-area-inset-bottom,0px))] [scroll-padding-top:16px]"
        >
          <div
            key={activeTab}
            className={
              !reducedMotion && navDirection === 'forward'
                ? 'ks-nav-enter-forward'
                : !reducedMotion && navDirection === 'backward'
                  ? 'ks-nav-enter-backward'
                  : undefined
            }
          >
            {children}
          </div>
        </main>
      </div>

      {/* Single polite live status region for progress & save updates */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage ?? ''}
      </div>
    </div>
  );
};
