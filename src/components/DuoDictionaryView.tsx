import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitCompare,
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, SIGN_ENTRIES } from '../data/signData';
import {
  PlaybackSpeed,
  SignCategory,
  SignEntry,
  SignSystem,
  UiLanguage,
} from '../types/sign';
import { analyzeLetterBreakdown, MAX_LETTER_BREAKDOWN_GROUPS } from '../utils/prepareLetters';
import { getUiCopy } from '../utils/i18n';
import {
  DictionaryScope,
  filterSigns,
  makeSignKey,
} from '../utils/searchSigns';
import {
  canCompareCounterparts,
  getContentTrustBadgeText,
  getSignPrimaryLabel,
  getSignSecondaryLabel,
  getTargetLanguageLabel,
  resolveSignMedia,
} from '../utils/signMedia';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { BottomSheet } from './BottomSheet';
import { SignStage } from './SignStage';

export interface DictionaryFilterState {
  query: string;
  category: SignCategory | 'all';
  scope: DictionaryScope;
  videoOnly: boolean;
  selectedId: string | null;
  detailOpenNonce?: number;
}

interface DuoDictionaryViewProps {
  signSystem: SignSystem;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  defaultSlowVideo: boolean;
  savedKeys: string[];
  recentKeys: string[];
  filterState: DictionaryFilterState;
  onChangeFilterState: React.Dispatch<React.SetStateAction<DictionaryFilterState>>;
  onToggleSaveSign: (system: SignSystem, signId: string) => void;
  onPracticeInCamera: (signId: string, speed: PlaybackSpeed, system: SignSystem) => void;
  pendingDictionaryReturn?: { signId: string; nonce: number } | null;
  onConsumeDictionaryReturn?: () => void;
  signEntries?: SignEntry[];
  onPlaybackActivityChange?: (playing: boolean) => void;
}

export const DuoDictionaryView: React.FC<DuoDictionaryViewProps> = ({
  signSystem,
  uiLanguage,
  reducedMotion,
  defaultSlowVideo,
  savedKeys,
  recentKeys,
  filterState,
  onChangeFilterState,
  onToggleSaveSign,
  onPracticeInCamera,
  pendingDictionaryReturn = null,
  onConsumeDictionaryReturn,
  signEntries = SIGN_ENTRIES,
  onPlaybackActivityChange,
}) => {
  const copy = getUiCopy(uiLanguage);
  const { query, category, scope, videoOnly, selectedId } = filterState;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const catWrapperRef = useRef<HTMLDivElement | null>(null);
  const categoryScrollRef = useRef<HTMLDivElement | null>(null);
  const wordButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const lastClosedWordIdRef = useRef<string | null>(null);
  const lastHandledDetailNonceRef = useRef<number>(filterState.detailOpenNonce ?? 0);
  const lastHandledReturnNonceRef = useRef<number>(0);
  const onConsumeDictionaryReturnRef = useRef(onConsumeDictionaryReturn);
  onConsumeDictionaryReturnRef.current = onConsumeDictionaryReturn;
  const wasCanSplitRef = useRef<boolean>(false);

  const [canSplit, setCanSplit] = useState<boolean>(false);
  const [wrapCategories, setWrapCategories] = useState<boolean>(false);
  const [canScrollCatLeft, setCanScrollCatLeft] = useState<boolean>(false);
  const [canScrollCatRight, setCanScrollCatRight] = useState<boolean>(false);
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [detailLang, setDetailLang] = useState<SignSystem>(signSystem);
  const [slowMode, setSlowMode] = useState<boolean>(defaultSlowVideo);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [showGuidance, setShowGuidance] = useState<boolean>(false);
  const [showSpeller, setShowSpeller] = useState<boolean>(false);
  const [spellText, setSpellText] = useState<string>('');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const updateCategoryScrollState = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    setCanScrollCatLeft(el.scrollLeft > 2);
    setCanScrollCatRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  // Split only when container width cleanly sustains list >= 240 and detail >= 320 + gap;
  // wrap category chips cleanly when available width cannot hold scrollable chip + arrow buttons at current text scale
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setCanSplit(w >= 584);
      const availableW = catWrapperRef.current?.clientWidth || w;
      const rootPx =
        typeof window !== 'undefined'
          ? parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16
          : 16;
      setWrapCategories(availableW > 0 && availableW < 104 + Math.ceil(rootPx * 13.5));
      updateCategoryScrollState();
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      if (catWrapperRef.current) ro.observe(catWrapperRef.current);
      if (categoryScrollRef.current) ro.observe(categoryScrollRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [updateCategoryScrollState]);

  useEffect(() => {
    updateCategoryScrollState();
  }, [uiLanguage, wrapCategories, updateCategoryScrollState]);

  // Close sheet cleanly when rotating from narrow stacked view to wide split view
  useEffect(() => {
    if (!wasCanSplitRef.current && canSplit && sheetOpen) {
      setSheetOpen(false);
    }
    wasCanSplitRef.current = canSplit;
  }, [canSplit, sheetOpen]);

  useEffect(() => {
    setDetailLang(signSystem);
  }, [signSystem]);

  // Only open narrow detail sheet automatically on explicit deep-links (detailOpenNonce)
  useEffect(() => {
    const nonce = filterState.detailOpenNonce ?? 0;
    if (nonce > 0 && nonce !== lastHandledDetailNonceRef.current) {
      lastHandledDetailNonceRef.current = nonce;
      if (selectedId && !canSplit) {
        setSheetOpen(true);
      }
    }
  }, [filterState.detailOpenNonce, selectedId, canSplit]);

  // Restore focus to the previously selected word button (or search input) after returning from Practice.
  // Runs in raf2 so it executes cleanly after TabMountNotifier's raf1 scroll restore and stays StrictMode-safe.
  useEffect(() => {
    if (
      !pendingDictionaryReturn ||
      pendingDictionaryReturn.nonce <= 0 ||
      lastHandledReturnNonceRef.current === pendingDictionaryReturn.nonce
    ) {
      return;
    }

    let cancelled = false;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const target =
          wordButtonRefs.current[pendingDictionaryReturn.signId] ?? searchInputRef.current;
        if (target && target.isConnected) {
          if (typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ block: 'nearest' });
          }
          target.focus({ preventScroll: true });
        }
        lastHandledReturnNonceRef.current = pendingDictionaryReturn.nonce;
        onConsumeDictionaryReturnRef.current?.();
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [pendingDictionaryReturn]);

  const result = useMemo(
    () =>
      filterSigns(signEntries, {
        query,
        category,
        system: signSystem,
        videoOnly: signSystem === 'thsl' ? videoOnly : false,
        scope,
        savedKeys,
        recentKeys,
      }),
    [signEntries, query, category, signSystem, videoOnly, scope, savedKeys, recentKeys]
  );

  const previewHiddenItems = useMemo(() => {
    if (result.items.length > 0 || result.emptyReason !== 'hidden-by-video-filter') {
      return [];
    }
    const ordered: SignEntry[] = [];
    if (result.exactHiddenByVideoMatch) {
      ordered.push(result.exactHiddenByVideoMatch);
    }
    for (const item of result.hiddenByVideoItems) {
      if (ordered.some((o) => o.id === item.id)) continue;
      ordered.push(item);
      if (ordered.length >= 5) break;
    }
    return ordered;
  }, [result]);

  // Clear stale selection whenever filters/system hide the selected item
  useEffect(() => {
    if (!selectedId) return;
    const stillVisible =
      result.items.some((s) => s.id === selectedId) ||
      previewHiddenItems.some((s) => s.id === selectedId);
    if (!stillVisible) {
      setSheetOpen(false);
      onChangeFilterState((prev) => ({
        ...prev,
        selectedId: canSplit ? result.items[0]?.id ?? null : null,
      }));
    }
  }, [selectedId, result.items, previewHiddenItems, canSplit, onChangeFilterState]);

  const selectedSign = useMemo(() => {
    if (!selectedId) return canSplit ? result.items[0] ?? null : null;
    const inItems = result.items.find((s) => s.id === selectedId);
    if (inItems) return inItems;
    const inPreview = previewHiddenItems.find((s) => s.id === selectedId);
    if (inPreview) return inPreview;
    return canSplit ? result.items[0] ?? null : null;
  }, [selectedId, canSplit, result.items, previewHiddenItems]);

  const handleCloseSheet = useCallback(() => {
    const closingId = selectedId;
    lastClosedWordIdRef.current = closingId;
    onPlaybackActivityChange?.(false);
    setSheetOpen(false);
    onChangeFilterState((prev) => ({ ...prev, selectedId: null }));
    if (closingId) {
      window.requestAnimationFrame(() => {
        const target = wordButtonRefs.current[closingId];
        if (target && typeof target.focus === 'function') {
          target.focus({ preventScroll: true });
        }
      });
    }
  }, [selectedId, onChangeFilterState, onPlaybackActivityChange]);

  const handleScrollCategories = (delta: number) => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  const handleSelectHiddenMatch = (sign: SignEntry) => {
    playTap();
    onChangeFilterState((prev) => ({
      ...prev,
      videoOnly: false,
      selectedId: sign.id,
    }));
    setDetailLang(signSystem);
    setShowCompare(false);
    setShowGuidance(false);
    if (!canSplit) setSheetOpen(true);
  };

  const speakWord = (sign: SignEntry, lang: SignSystem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(copy.common.speechUnavailable);
      return;
    }
    setSpeechNotice(null);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(getSignPrimaryLabel(sign, lang));
    u.lang = lang === 'thsl' ? 'th-TH' : 'en-US';
    u.onerror = () => setSpeechNotice(copy.common.speechUnavailable);
    window.speechSynthesis.speak(u);
  };

  const savedInSystemCount = useMemo(
    () => savedKeys.filter((k) => k.startsWith(`${signSystem}:`)).length,
    [savedKeys, signSystem]
  );
  const recentInSystemCount = useMemo(
    () => recentKeys.filter((k) => k.startsWith(`${signSystem}:`)).length,
    [recentKeys, signSystem]
  );

  const renderDetailContent = (sign: SignEntry) => {
    const isSaved = savedKeys.includes(makeSignKey(detailLang, sign.id));
    const resolvedMedia = resolveSignMedia(sign, detailLang);
    const activeParams = resolvedMedia.params;
    const compareCheck = canCompareCounterparts(sign);
    const canCompareNow = compareCheck.allowed;
    const tipText =
      activeParams.memoryTip || (detailLang === 'isl' ? copy.systems.islReviewNote : '');

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-ks-ink-secondary">
              {getTargetLanguageLabel(resolvedMedia, uiLanguage)}
            </span>
            <h2 className="text-xl font-bold text-ks-ink">
              {getSignPrimaryLabel(sign, detailLang)}
            </h2>
            <p className="text-sm font-medium text-ks-ink-secondary">
              {getSignSecondaryLabel(sign, detailLang)} · {sign.phoneticTh}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => speakWord(sign, detailLang)}
              aria-label={copy.common.speak}
              className="ks-focus-ring flex h-12 w-12 items-center justify-center rounded-control border-2 border-ks-border bg-ks-correction-soft text-ks-correction-ink"
            >
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-pressed={isSaved}
              onClick={() => {
                playTap();
                onToggleSaveSign(detailLang, sign.id);
              }}
              className={`ks-focus-ring inline-flex min-h-[48px] items-center gap-1.5 rounded-control border-2 px-3 text-sm font-bold ${
                isSaved
                  ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                  : 'border-ks-border bg-white text-ks-ink-secondary'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
              <span>{isSaved ? copy.dictionary.savedWord : copy.dictionary.saveWord}</span>
            </button>
          </div>
        </div>

        {speechNotice && (
          <div className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-2 text-xs font-bold text-ks-reward-ink">
            {speechNotice}
          </div>
        )}

        {/* Primary ThSL track header + separate pending draft note toggle (no fake peer language tabs) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="pending-draft-toggle"
            aria-pressed={detailLang === 'isl'}
            onClick={() => {
              playTap();
              setShowCompare(false);
              setDetailLang((prev) => (prev === 'isl' ? 'thsl' : 'isl'));
            }}
            className={`ks-focus-ring inline-flex max-w-full min-h-[44px] items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-left text-xs font-bold whitespace-normal break-words ${
              detailLang === 'isl'
                ? 'border-ks-reward-depth bg-ks-reward-soft text-ks-reward-ink'
                : 'border-ks-border-control/50 bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
            }`}
          >
            <span>
              {detailLang === 'isl'
                ? copy.dictionary.closeDraftNote
                : copy.dictionary.openDraftNote}
            </span>
          </button>

          {canCompareNow ? (
            <button
              type="button"
              aria-pressed={showCompare}
              onClick={() => {
                playTap();
                setShowCompare((v) => !v);
              }}
              className={`ks-focus-ring inline-flex max-w-full min-h-[44px] items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-left text-xs font-bold whitespace-normal break-words ${
                showCompare
                  ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                  : 'border-ks-border bg-white text-ks-ink-secondary'
              }`}
            >
              <GitCompare className="h-[16px] w-[16px] shrink-0" aria-hidden="true" />
              <span>{copy.dictionary.compareSystems}</span>
            </button>
          ) : null}
        </div>

        {!canCompareNow && (
          <p className="rounded-control border border-ks-border bg-ks-surface-subtle px-3 py-2 text-xs font-medium text-ks-ink-secondary">
            {copy.dictionary.compareBlockedNote}
          </p>
        )}

        {/* Stacked vertical comparison ONLY when both counterparts are reviewed & video-backed */}
        {showCompare && canCompareNow ? (
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-control border border-ks-border bg-ks-canvas p-3">
              <div className="mb-2 text-xs font-bold text-ks-ink-secondary">
                {getTargetLanguageLabel(resolveSignMedia(sign, 'thsl'), uiLanguage)}
              </div>
              <SignStage
                sign={sign}
                system="thsl"
                uiLanguage={uiLanguage}
                speed={slowMode ? 0.5 : 1}
                onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                reducedMotion={reducedMotion}
                onPlayingChange={onPlaybackActivityChange}
                compact
              />
            </div>
            <div className="rounded-control border border-ks-border bg-ks-canvas p-3">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-ks-ink-secondary">
                  {getTargetLanguageLabel(resolveSignMedia(sign, 'isl'), uiLanguage)}
                </span>
              </div>
              <SignStage
                sign={sign}
                system="isl"
                uiLanguage={uiLanguage}
                speed={slowMode ? 0.5 : 1}
                onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                reducedMotion={reducedMotion}
                onPlayingChange={onPlaybackActivityChange}
                compact
              />
            </div>
          </div>
        ) : (
          <SignStage
            key={`${sign.id}:${detailLang}`}
            sign={sign}
            system={detailLang}
            uiLanguage={uiLanguage}
            speed={slowMode ? 0.5 : 1}
            onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
            reducedMotion={reducedMotion}
            onPlayingChange={onPlaybackActivityChange}
            autoPlay={!reducedMotion}
          />
        )}

        {!showCompare && tipText && (
          <div className="rounded-control border border-ks-border bg-ks-reward-soft p-3 text-sm font-semibold text-ks-reward-ink">
            {tipText}
          </div>
        )}

        <button
          type="button"
          aria-expanded={showGuidance}
          onClick={() => setShowGuidance((v) => !v)}
          className="ks-focus-ring flex min-h-[44px] w-full items-center justify-between rounded-control border border-ks-border bg-ks-surface-subtle px-3.5 py-2 text-sm font-bold text-ks-ink"
        >
          <span>{showGuidance ? copy.learn.hideGuide : copy.learn.showGuide}</span>
          {showGuidance ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showGuidance && (
          <dl className="space-y-1.5 rounded-control border border-ks-border bg-white p-3.5 text-sm text-ks-ink">
            <div>
              <dt className="inline font-bold">{copy.common.handshape}: </dt>
              <dd className="inline">{activeParams.handshape}</dd>
            </div>
            <div>
              <dt className="inline font-bold">{copy.common.location}: </dt>
              <dd className="inline">{activeParams.location}</dd>
            </div>
            <div>
              <dt className="inline font-bold">{copy.common.movement}: </dt>
              <dd className="inline">{activeParams.movement}</dd>
            </div>
            <div>
              <dt className="inline font-bold">{copy.common.orientation}: </dt>
              <dd className="inline">{activeParams.orientation}</dd>
            </div>
            <div>
              <dt className="inline font-bold">{copy.common.expression}: </dt>
              <dd className="inline">{activeParams.expression}</dd>
            </div>
            {activeParams.differenceNote && (
              <div className="pt-1 text-xs font-semibold text-ks-ink-secondary">
                {activeParams.differenceNote}
              </div>
            )}
          </dl>
        )}

        <ActionButton
          variant="primary"
          fullWidth
          onClick={() => {
            setSheetOpen(false);
            onPracticeInCamera(sign.id, slowMode ? 0.5 : 1, detailLang);
          }}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>{copy.dictionary.practiceThisSign}</span>
        </ActionButton>
      </div>
    );
  };

  const scopeLabel =
    scope === 'saved'
      ? copy.dictionary.scopeSaved
      : scope === 'recent'
        ? copy.dictionary.scopeRecent
        : copy.dictionary.scopeAll;
  const categoryLabel =
    uiLanguage === 'en' ? CATEGORY_LABELS[category].en : CATEGORY_LABELS[category].th;
  const activeVideoFilter = signSystem === 'thsl' && result.hasAnyVideoInSystem && videoOnly;
  const allCategoryMatchesLackVideo =
    activeVideoFilter &&
    result.emptyReason === 'hidden-by-category-filter' &&
    !signEntries.some((entry) => {
      const key = makeSignKey(signSystem, entry.id);
      if (scope === 'saved' && !savedKeys.includes(key)) return false;
      if (scope === 'recent' && !recentKeys.includes(key)) return false;
      const nq = query.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('th');
      if (nq) {
        const hit = [entry.wordTh, entry.wordEn, entry.phoneticTh].some((t) =>
          t.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('th').includes(nq)
        );
        if (!hit) return false;
      }
      return resolveSignMedia(entry, signSystem).hasVideo;
    });

  return (
    <div
      ref={containerRef}
      className="mx-auto flex w-full flex-col gap-4 px-[12px] pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]"
    >
      {/* Search + Fingerspelling Bar */}
      <div className="flex flex-col gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-[12px]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-full min-w-[min(100%,14rem)] flex-1 items-center gap-1 rounded-control border-2 border-ks-border-control bg-white focus-within:outline focus-within:outline-[3px] focus-within:outline-ks-focus focus-within:outline-offset-2">
            <label htmlFor="ks-dict-search" className="sr-only">
              {copy.dictionary.searchLabel}
            </label>
            <Search
              className="ml-2.5 h-[18px] w-[18px] shrink-0 text-ks-ink-secondary"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id="ks-dict-search"
              type="text"
              role="searchbox"
              autoComplete="off"
              enterKeyHint="search"
              value={query}
              onChange={(e) =>
                onChangeFilterState((prev) => ({ ...prev, query: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Escape' && query) {
                  e.preventDefault();
                  onChangeFilterState((prev) => ({ ...prev, query: '' }));
                  searchInputRef.current?.focus();
                }
              }}
              placeholder={copy.dictionary.searchPlaceholder}
              className="ks-search-input-bare min-h-[44px] min-w-0 flex-1 bg-transparent px-2 py-2 text-base font-medium text-ks-ink focus:outline-none"
            />
            {query.length > 0 && (
              <button
                type="button"
                aria-label={copy.dictionary.clearSearch}
                onClick={() => {
                  onChangeFilterState((prev) => ({ ...prev, query: '' }));
                  searchInputRef.current?.focus();
                }}
                className="ks-focus-ring mr-0.5 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] bg-ks-surface-subtle text-ks-ink hover:bg-ks-border"
              >
                <X className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={showSpeller}
            onClick={() => {
              playTap();
              setShowSpeller((v) => !v);
            }}
            className={`ks-focus-ring min-h-[48px] max-w-full rounded-control border-2 px-3.5 py-2 text-sm font-bold whitespace-normal break-words ${
              showSpeller
                ? 'border-ks-reward-depth bg-ks-reward text-ks-reward-ink'
                : 'border-ks-border-control/60 bg-white text-ks-ink hover:bg-ks-surface-subtle'
            }`}
          >
            {copy.dictionary.spellerToggle}
          </button>
        </div>

        {/* Letter breakdown preview (not a fingerspelling lesson) */}
        {showSpeller && (() => {
          const breakdown = spellText.trim()
            ? analyzeLetterBreakdown(spellText, MAX_LETTER_BREAKDOWN_GROUPS)
            : null;
          return (
            <div className="space-y-2.5 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft p-3.5">
              <label htmlFor="ks-speller-input" className="block text-xs font-bold text-ks-reward-ink">
                {copy.dictionary.spellerDisclaimer}
              </label>
              <p className="text-xs font-semibold text-ks-ink-secondary">
                {copy.dictionary.spellerLimitNote(MAX_LETTER_BREAKDOWN_GROUPS)}
              </p>
              <input
                id="ks-speller-input"
                type="text"
                autoComplete="off"
                value={spellText}
                onChange={(e) => setSpellText(e.target.value)}
                placeholder={copy.dictionary.spellerPlaceholder}
                className="ks-focus-ring min-h-[44px] w-full rounded-control border-2 border-ks-border-control bg-white px-3 py-1.5 text-base font-medium text-ks-ink"
              />
              {breakdown && breakdown.items.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {breakdown.items.map(({ ch, supported }, idx) => {
                      if (ch === ' ') return <div key={idx} className="w-3" aria-hidden="true" />;
                      return (
                        <div
                          key={idx}
                          title={supported ? ch : copy.dictionary.spellerUnsupported(ch)}
                          className={`flex min-h-[48px] min-w-[44px] flex-col items-center justify-center rounded-control border-2 px-2 py-1 text-center ${
                            supported
                              ? 'border-ks-border bg-white text-ks-ink'
                              : 'border-ks-correction-depth bg-ks-correction-soft text-ks-correction-ink'
                          }`}
                        >
                          <span className="text-base font-bold">{ch}</span>
                          {!supported && (
                            <span className="text-[10px] font-bold">
                              {uiLanguage === 'en' ? 'Unsupported' : 'ไม่รองรับ'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {breakdown.unsupportedChars.length > 0 && (
                    <p role="status" className="text-xs font-bold text-ks-correction-ink">
                      {copy.dictionary.spellerUnsupportedList(
                        breakdown.unsupportedChars.join(' ')
                      )}
                    </p>
                  )}
                  {breakdown.truncated && (
                    <p role="status" className="text-xs font-bold text-ks-reward-ink">
                      {copy.dictionary.spellerTruncated(
                        breakdown.limit,
                        breakdown.totalGroups
                      )}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Scope Tabs + Asset-accurate Video Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label={uiLanguage === 'en' ? 'List scope' : 'ขอบเขตรายการ'}>
            {(
              [
                { id: 'all' as DictionaryScope, label: `${copy.dictionary.scopeAll} (${signEntries.length})` },
                { id: 'saved' as DictionaryScope, label: `${copy.dictionary.scopeSaved} (${savedInSystemCount})` },
                { id: 'recent' as DictionaryScope, label: `${copy.dictionary.scopeRecent} (${recentInSystemCount})` },
              ] as const
            ).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    playTap();
                    onChangeFilterState((prev) => ({ ...prev, scope: tab.id }));
                  }}
                  className={`ks-focus-ring min-h-[44px] max-w-full rounded-control border-2 px-3 py-1.5 text-sm font-bold tabular-nums whitespace-normal break-words ${
                    active
                      ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                      : 'border-ks-border-control/45 bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {result.hasAnyVideoInSystem ? (
            <button
              type="button"
              aria-pressed={videoOnly}
              onClick={() => {
                playTap();
                onChangeFilterState((prev) => ({ ...prev, videoOnly: !prev.videoOnly }));
              }}
              className={`ks-focus-ring min-h-[44px] max-w-full rounded-control border-2 px-3 py-1.5 text-xs font-bold tabular-nums whitespace-normal break-words ${
                videoOnly
                  ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                  : 'border-ks-border-control/50 bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
              }`}
            >
              {videoOnly
                ? copy.dictionary.videoFilterOn(
                    result.videoCountInScopeAndCategory,
                    result.scopeTotalCount
                  )
                : copy.dictionary.videoFilterAll(result.scopeTotalCount)}
            </button>
          ) : (
            <span className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-1.5 text-xs font-bold text-ks-reward-ink">
              {copy.dictionary.noSystemVideo}
            </span>
          )}
        </div>

        {/* Discoverable Category Chips: wrap cleanly when narrow/large-text, horizontal scroll strip when roomy */}
        <div ref={catWrapperRef} className="w-full min-w-0">
          {wrapCategories ? (
            <div className="flex flex-wrap gap-[8px]">
              {(Object.keys(CATEGORY_LABELS) as (SignCategory | 'all')[]).map((cat) => {
                const active = category === cat;
                const info = CATEGORY_LABELS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      playTap();
                      onChangeFilterState((prev) => ({ ...prev, category: cat }));
                    }}
                    className={`ks-focus-ring inline-flex max-w-full min-h-[44px] min-w-0 items-center gap-1.5 rounded-control border-2 px-[10px] py-[6px] text-left text-sm font-bold whitespace-normal break-words [overflow-wrap:anywhere] ${
                      active
                        ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                        : 'border-ks-border-control/45 bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
                    }`}
                  >
                    <span aria-hidden="true" className="shrink-0">
                      {info.emoji}
                    </span>
                    <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">
                      {uiLanguage === 'en' ? info.en : info.th}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {(canScrollCatLeft || canScrollCatRight) && (
                <button
                  type="button"
                  aria-label={copy.dictionary.scrollCategoriesLeft}
                  disabled={!canScrollCatLeft}
                  onClick={() => handleScrollCategories(-180)}
                  className="ks-focus-ring flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-control border-2 border-ks-border-control/50 bg-white text-ks-ink disabled:opacity-35"
                >
                  <ChevronLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              )}
              <div
                ref={categoryScrollRef}
                onScroll={updateCategoryScrollState}
                className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1.5"
              >
                {(Object.keys(CATEGORY_LABELS) as (SignCategory | 'all')[]).map((cat) => {
                  const active = category === cat;
                  const info = CATEGORY_LABELS[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        playTap();
                        onChangeFilterState((prev) => ({ ...prev, category: cat }));
                      }}
                      className={`ks-focus-ring inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-sm font-bold whitespace-nowrap ${
                        active
                          ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                          : 'border-ks-border-control/45 bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
                      }`}
                    >
                      <span aria-hidden="true">{info.emoji}</span>
                      <span>{uiLanguage === 'en' ? info.en : info.th}</span>
                    </button>
                  );
                })}
              </div>
              {(canScrollCatLeft || canScrollCatRight) && (
                <button
                  type="button"
                  aria-label={copy.dictionary.scrollCategoriesRight}
                  disabled={!canScrollCatRight}
                  onClick={() => handleScrollCategories(180)}
                  className="ks-focus-ring flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-control border-2 border-ks-border-control/50 bg-white text-ks-ink disabled:opacity-35"
                >
                  <ChevronRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clear Active Filter & Count Summary */}
      <p
        aria-live="polite"
        className="break-words px-1 text-xs font-bold text-ks-ink-secondary tabular-nums"
      >
        {uiLanguage === 'en'
          ? `${scopeLabel}${category !== 'all' ? ` · ${categoryLabel}` : ''} · ${activeVideoFilter ? 'Clips only' : 'All formats'} · Showing ${result.items.length} item(s)`
          : `ขอบเขต: ${scopeLabel}${category !== 'all' ? ` · ${categoryLabel}` : ''} · ${activeVideoFilter ? 'เฉพาะที่มีคลิป' : 'รวมคำอธิบาย'} · แสดง ${result.items.length} คำ`}
      </p>

      {/* Master-Detail Split (>=584px container) or Stacked List */}
      <div className={canSplit ? 'grid grid-cols-[minmax(240px,1fr)_minmax(320px,1.35fr)] items-start gap-4' : 'space-y-3'}>
        {/* Word List */}
        <div className="min-w-0 space-y-2">
          {result.items.length === 0 ? (
            result.emptyReason === 'hidden-by-video-filter' ? (
              <div className="space-y-3 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-4">
                <p className="break-words text-base font-bold leading-snug text-ks-reward-ink">
                  {result.exactHiddenByVideoMatch
                    ? copy.dictionary.hiddenExactVideoNotice(
                        getSignPrimaryLabel(result.exactHiddenByVideoMatch, signSystem)
                      )
                    : copy.dictionary.hiddenManyVideoNotice(
                        result.hiddenByVideoItems.length,
                        scope === 'all' ? undefined : scopeLabel
                      )}
                </p>

                <ActionButton
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    playTap();
                    onChangeFilterState((prev) => ({ ...prev, videoOnly: false }));
                  }}
                >
                  {copy.dictionary.includeTextOnlyKeepQuery}
                </ActionButton>

                <div className="space-y-2">
                  {previewHiddenItems.map((sign) => (
                    <button
                      key={sign.id}
                      ref={(el) => {
                        wordButtonRefs.current[sign.id] = el;
                      }}
                      type="button"
                      onClick={() => handleSelectHiddenMatch(sign)}
                      className="ks-focus-ring flex min-h-[60px] w-full items-center justify-between gap-3 rounded-panel border-2 border-ks-reward-depth bg-white px-4 py-3 text-left transition-colors hover:bg-ks-surface-subtle"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-base font-bold leading-snug text-ks-ink">
                          {getSignPrimaryLabel(sign, signSystem)}
                        </div>
                        <div className="break-words text-xs font-medium leading-snug text-ks-ink-secondary">
                          {getSignSecondaryLabel(sign, signSystem)} · {copy.dictionary.noClipBadge}
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-control border border-ks-border bg-ks-surface-subtle text-ks-ink"
                      >
                        <Play className="h-[16px] w-[16px]" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : result.emptyReason === 'hidden-by-category-filter' ? (
              <div className="space-y-3 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-5 text-center">
                <p className="break-words text-base font-bold leading-snug text-ks-reward-ink">
                  {copy.dictionary.hiddenByCategoryNotice(result.matchesInScopeWithoutCategoryCount)}
                </p>
                <div className="flex justify-center">
                  <ActionButton
                    variant="primary"
                    onClick={() => {
                      playTap();
                      onChangeFilterState((prev) => ({
                        ...prev,
                        category: 'all',
                        videoOnly: allCategoryMatchesLackVideo ? false : prev.videoOnly,
                      }));
                    }}
                  >
                    {allCategoryMatchesLackVideo
                      ? copy.dictionary.showAllCategoriesIncludeText
                      : copy.dictionary.showAllCategoriesKeepQuery}
                  </ActionButton>
                </div>
              </div>
            ) : (
              <div className="space-y-4 rounded-panel border-2 border-ks-border bg-ks-surface p-5 text-center">
                <p className="break-words text-base font-bold leading-snug text-ks-ink">
                  {result.emptyReason === 'no-saved'
                    ? copy.dictionary.emptySaved
                    : result.emptyReason === 'no-recent'
                      ? copy.dictionary.emptyRecent
                      : result.emptyReason === 'unavailable-media'
                        ? copy.dictionary.noSystemVideo
                        : query.trim()
                          ? copy.dictionary.emptyMatchesQuery(query.trim())
                          : copy.dictionary.emptyMatches}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {(result.emptyReason === 'no-saved' || result.emptyReason === 'no-recent') && (
                    <ActionButton
                      variant="primary"
                      onClick={() => {
                        playTap();
                        onChangeFilterState((prev) => ({ ...prev, scope: 'all' }));
                      }}
                    >
                      {copy.dictionary.browseAllSigns}
                    </ActionButton>
                  )}
                  {(result.emptyReason === 'no-matches' ||
                    result.emptyReason === 'unavailable-media') &&
                    (query || category !== 'all' || scope !== 'all' || videoOnly) && (
                      <ActionButton
                        variant="primary"
                        onClick={() => {
                          playTap();
                          onChangeFilterState({
                            query: '',
                            category: 'all',
                            scope: 'all',
                            videoOnly: false,
                            selectedId: null,
                          });
                        }}
                      >
                        {copy.dictionary.clearFilters}
                      </ActionButton>
                    )}
                </div>
              </div>
            )
          ) : (
            <div className="space-y-2">
              {result.items.map((sign) => {
                const isSelected = selectedSign?.id === sign.id;
                const media = resolveSignMedia(sign, signSystem);
                const isSaved = savedKeys.includes(makeSignKey(signSystem, sign.id));
                return (
                  <button
                    key={sign.id}
                    ref={(el) => {
                      wordButtonRefs.current[sign.id] = el;
                    }}
                    type="button"
                    aria-current={isSelected ? (canSplit ? 'true' : undefined) : undefined}
                    data-selected-word={isSelected ? 'true' : undefined}
                    onClick={() => {
                      playTap();
                      onChangeFilterState((prev) => ({ ...prev, selectedId: sign.id }));
                      setDetailLang(signSystem);
                      setShowCompare(false);
                      setShowGuidance(false);
                      if (!canSplit) setSheetOpen(true);
                    }}
                    className={`ks-focus-ring flex min-h-[60px] w-full items-center justify-between gap-3 rounded-panel border-2 px-4 py-3 text-left transition-colors ${
                      isSelected
                        ? 'border-ks-primary-depth bg-ks-primary-soft'
                        : 'border-ks-border bg-ks-surface hover:bg-ks-surface-subtle'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words text-base font-bold leading-snug text-ks-ink">
                          {getSignPrimaryLabel(sign, signSystem)}
                        </span>
                        {isSaved && (
                          <Bookmark
                            className="h-[14px] w-[14px] shrink-0 fill-ks-primary-depth text-ks-primary-depth"
                            aria-label={copy.dictionary.savedWord}
                          />
                        )}
                      </div>
                      <div className="break-words text-xs font-medium leading-snug text-ks-ink-secondary">
                        {getSignSecondaryLabel(sign, signSystem)} ·{' '}
                        {getContentTrustBadgeText(media, uiLanguage)}
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-control border border-ks-border bg-white text-ks-ink"
                    >
                      <Play className="h-[16px] w-[16px]" />
                    </span>
                  </button>
                );
              })}

              {result.hiddenByVideoItems.length > 0 &&
                (query.trim().length > 0 || scope !== 'all') && (
                  <div className="space-y-2 rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft p-3.5">
                    <p className="break-words text-sm font-bold leading-snug text-ks-reward-ink">
                      {result.exactHiddenByVideoMatch
                        ? copy.dictionary.hiddenExactVideoNotice(
                            getSignPrimaryLabel(result.exactHiddenByVideoMatch, signSystem)
                          )
                        : copy.dictionary.hiddenManyVideoNotice(
                            result.hiddenByVideoItems.length,
                            scope === 'all' ? undefined : scopeLabel
                          )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {result.exactHiddenByVideoMatch && (
                        <ActionButton
                          variant="secondary"
                          onClick={() => handleSelectHiddenMatch(result.exactHiddenByVideoMatch!)}
                        >
                          {getSignPrimaryLabel(result.exactHiddenByVideoMatch, signSystem)}
                        </ActionButton>
                      )}
                      <ActionButton
                        variant="primary"
                        onClick={() => {
                          playTap();
                          onChangeFilterState((prev) => ({ ...prev, videoOnly: false }));
                        }}
                      >
                        {copy.dictionary.includeTextOnlyKeepQuery}
                      </ActionButton>
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Inline Split Detail Pane when wide enough */}
        {canSplit && (
          <aside
            aria-label={uiLanguage === 'en' ? 'Sign detail' : 'รายละเอียดคำศัพท์'}
            className="sticky top-4 min-w-[320px] rounded-panel border-2 border-ks-border bg-ks-surface p-5"
          >
            {selectedSign ? (
              renderDetailContent(selectedSign)
            ) : (
              <p className="py-12 text-center text-sm font-medium text-ks-ink-secondary">
                {copy.dictionary.selectPrompt}
              </p>
            )}
          </aside>
        )}
      </div>

      {/* Narrow Screen Detail BottomSheet */}
      <BottomSheet
        open={!canSplit && sheetOpen && selectedSign !== null}
        onClose={handleCloseSheet}
        title={selectedSign ? getSignPrimaryLabel(selectedSign, detailLang) : ''}
        closeLabel={copy.common.close}
      >
        {selectedSign && renderDetailContent(selectedSign)}
      </BottomSheet>
    </div>
  );
};
