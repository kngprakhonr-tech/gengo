import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  ChevronDown,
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
import { prepareLetters } from '../utils/prepareLetters';
import { getUiCopy } from '../utils/i18n';
import {
  DictionaryScope,
  filterSigns,
  makeSignKey,
} from '../utils/searchSigns';
import {
  getSignPrimaryLabel,
  getSignSecondaryLabel,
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
}) => {
  const copy = getUiCopy(uiLanguage);
  const { query, category, scope, videoOnly, selectedId } = filterState;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canSplit, setCanSplit] = useState<boolean>(false);
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [detailLang, setDetailLang] = useState<SignSystem>(signSystem);
  const [slowMode, setSlowMode] = useState<boolean>(defaultSlowVideo);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [showGuidance, setShowGuidance] = useState<boolean>(false);
  const [showSpeller, setShowSpeller] = useState<boolean>(false);
  const [spellText, setSpellText] = useState<string>('');
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Split only when container width cleanly sustains list >= 240 and detail >= 320 + gap
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setCanSplit(w >= 584);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    setDetailLang(signSystem);
  }, [signSystem]);

  useEffect(() => {
    if (selectedId && !canSplit) {
      setSheetOpen(true);
    }
  }, [selectedId, canSplit]);

  const result = useMemo(
    () =>
      filterSigns(SIGN_ENTRIES, {
        query,
        category,
        system: signSystem,
        videoOnly: signSystem === 'thsl' ? videoOnly : false,
        scope,
        savedKeys,
        recentKeys,
      }),
    [query, category, signSystem, videoOnly, scope, savedKeys, recentKeys]
  );

  const selectedSign = useMemo(() => {
    if (!selectedId) return canSplit ? result.items[0] ?? null : null;
    return SIGN_ENTRIES.find((s) => s.id === selectedId) ?? null;
  }, [selectedId, canSplit, result.items]);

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
    const activeParams = resolveSignMedia(sign, detailLang).params;
    const tipText =
      activeParams.memoryTip || (detailLang === 'isl' ? copy.systems.islReviewNote : '');

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-ks-ink-secondary">
              {detailLang === 'thsl' ? copy.systems.thslFull : copy.systems.islFull}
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

        {/* Compare Toggle & System Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label={copy.systems.switchGroupLabel}
            className="inline-flex rounded-control border-2 border-ks-border bg-ks-surface-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailLang === 'thsl'}
              onClick={() => {
                playTap();
                setDetailLang('thsl');
              }}
              className={`ks-focus-ring min-h-[40px] rounded-[8px] px-3 text-xs font-bold ${
                detailLang === 'thsl'
                  ? 'bg-ks-primary text-ks-primary-ink'
                  : 'text-ks-ink-secondary'
              }`}
            >
              {copy.systems.thslShort}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailLang === 'isl'}
              onClick={() => {
                playTap();
                setDetailLang('isl');
              }}
              className={`ks-focus-ring min-h-[40px] rounded-[8px] px-3 text-xs font-bold ${
                detailLang === 'isl'
                  ? 'bg-ks-primary text-ks-primary-ink'
                  : 'text-ks-ink-secondary'
              }`}
            >
              {copy.systems.islShort}
            </button>
          </div>

          {canSplit && (
            <button
              type="button"
              aria-pressed={showCompare}
              onClick={() => {
                playTap();
                setShowCompare((v) => !v);
              }}
              className={`ks-focus-ring inline-flex min-h-[44px] items-center gap-1.5 rounded-control border-2 px-3 py-1.5 text-xs font-bold ${
                showCompare
                  ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                  : 'border-ks-border bg-white text-ks-ink-secondary'
              }`}
            >
              <GitCompare className="h-4 w-4" aria-hidden="true" />
              <span>{copy.dictionary.compareSystems}</span>
            </button>
          )}
        </div>

        {/* Either side-by-side comparison on split tablet, or single SignStage (tab switch unmounts previous video cleanly) */}
        {showCompare && canSplit ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-control border border-ks-border bg-ks-canvas p-3">
              <div className="mb-2 text-xs font-bold text-ks-ink-secondary">
                {copy.systems.thslFull}
              </div>
              <SignStage
                sign={sign}
                system="thsl"
                uiLanguage={uiLanguage}
                speed={slowMode ? 0.5 : 1}
                onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                reducedMotion={reducedMotion}
                compact
              />
            </div>
            <div className="rounded-control border border-ks-border bg-ks-canvas p-3">
              <div className="mb-2 text-xs font-bold text-ks-ink-secondary">
                {copy.systems.islFull}
              </div>
              <SignStage
                sign={sign}
                system="isl"
                uiLanguage={uiLanguage}
                speed={slowMode ? 0.5 : 1}
                onSpeedChange={(spd) => setSlowMode(spd === 0.5)}
                reducedMotion={reducedMotion}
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
            autoPlay={!reducedMotion}
          />
        )}

        {tipText && (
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

  return (
    <div
      ref={containerRef}
      className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-4 pb-8 md600:px-6 wide840:px-8"
    >
      {/* Search + Fingerspelling Bar */}
      <div className="flex flex-col gap-3 rounded-panel border-2 border-ks-border bg-ks-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <label htmlFor="ks-dict-search" className="sr-only">
              {copy.dictionary.searchLabel}
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ks-ink-secondary"
              aria-hidden="true"
            />
            <input
              id="ks-dict-search"
              type="search"
              value={query}
              onChange={(e) =>
                onChangeFilterState((prev) => ({ ...prev, query: e.target.value }))
              }
              placeholder={copy.dictionary.searchPlaceholder}
              className="ks-focus-ring min-h-[48px] w-full rounded-control border-2 border-ks-border bg-white py-2 pr-10 pl-10 text-base font-medium text-ks-ink"
            />
            {query && (
              <button
                type="button"
                aria-label={copy.dictionary.clearFilters}
                onClick={() =>
                  onChangeFilterState((prev) => ({ ...prev, query: '' }))
                }
                className="ks-focus-ring absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg bg-ks-surface-subtle text-ks-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
            className={`ks-focus-ring min-h-[48px] rounded-control border-2 px-3.5 text-sm font-bold ${
              showSpeller
                ? 'border-ks-reward-depth bg-ks-reward text-ks-reward-ink'
                : 'border-ks-border bg-white text-ks-ink hover:bg-ks-surface-subtle'
            }`}
          >
            {copy.dictionary.spellerToggle}
          </button>
        </div>

        {/* Fingerspelling Speller */}
        {showSpeller && (
          <div className="space-y-2.5 rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft p-3.5">
            <label htmlFor="ks-speller-input" className="block text-xs font-bold text-ks-reward-ink">
              {copy.dictionary.spellerDisclaimer}
            </label>
            <input
              id="ks-speller-input"
              type="text"
              value={spellText}
              onChange={(e) => setSpellText(e.target.value)}
              placeholder={copy.dictionary.spellerPlaceholder}
              className="ks-focus-ring min-h-[44px] w-full rounded-control border-2 border-ks-border bg-white px-3 py-1.5 text-base font-medium text-ks-ink"
            />
            {spellText.trim() && (
              <div className="flex flex-wrap gap-2">
                {prepareLetters(spellText).map(({ ch, supported }, idx) => {
                  if (ch === ' ') return <div key={idx} className="w-3" />;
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
            )}
          </div>
        )}

        {/* Scope Tabs + Asset-accurate Video Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label={uiLanguage === 'en' ? 'List scope' : 'ขอบเขตรายการ'}>
            {(
              [
                { id: 'all' as DictionaryScope, label: `${copy.dictionary.scopeAll} (${SIGN_ENTRIES.length})` },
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
                  className={`ks-focus-ring min-h-[44px] rounded-control border-2 px-3 py-1.5 text-sm font-bold tabular-nums ${
                    active
                      ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                      : 'border-ks-border bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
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
              className={`ks-focus-ring min-h-[44px] rounded-control border-2 px-3 py-1.5 text-xs font-bold tabular-nums ${
                videoOnly
                  ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                  : 'border-ks-border bg-white text-ks-ink-secondary'
              }`}
            >
              {videoOnly
                ? copy.dictionary.videoOnlyOn(result.videoCountInSystem)
                : copy.dictionary.videoOnlyAll(SIGN_ENTRIES.length)}
            </button>
          ) : (
            <span className="rounded-control border border-ks-border bg-ks-reward-soft px-3 py-1.5 text-xs font-bold text-ks-reward-ink">
              {copy.dictionary.noSystemVideo}
            </span>
          )}
        </div>

        {/* Labeled Category Chips */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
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
                    : 'border-ks-border bg-white text-ks-ink-secondary hover:bg-ks-surface-subtle'
                }`}
              >
                <span aria-hidden="true">{info.emoji}</span>
                <span>{uiLanguage === 'en' ? info.en : info.th}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Split (>=584px container) or Stacked List */}
      <div className={canSplit ? 'grid grid-cols-[minmax(240px,1fr)_minmax(320px,1.35fr)] items-start gap-4' : 'space-y-3'}>
        {/* Word List */}
        <div className="min-w-0 space-y-2">
          {result.items.length === 0 ? (
            <div className="rounded-panel border-2 border-ks-border bg-ks-surface p-6 text-center">
              <p className="text-base font-bold text-ks-ink">
                {result.emptyReason === 'no-saved'
                  ? copy.dictionary.emptySaved
                  : result.emptyReason === 'no-recent'
                    ? copy.dictionary.emptyRecent
                    : result.emptyReason === 'unavailable-media'
                      ? copy.dictionary.noSystemVideo
                      : copy.dictionary.emptyMatches}
              </p>
              {(query || category !== 'all' || scope !== 'all' || videoOnly) && (
                <div className="mt-4 flex justify-center">
                  <ActionButton
                    variant="primary"
                    onClick={() =>
                      onChangeFilterState({
                        query: '',
                        category: 'all',
                        scope: 'all',
                        videoOnly: false,
                        selectedId: null,
                      })
                    }
                  >
                    {copy.dictionary.clearFilters}
                  </ActionButton>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {result.items.map((sign) => {
                const isSelected = selectedSign?.id === sign.id;
                const media = resolveSignMedia(sign, signSystem);
                const isSaved = savedKeys.includes(makeSignKey(signSystem, sign.id));
                return (
                  <button
                    key={sign.id}
                    type="button"
                    aria-current={isSelected && canSplit ? 'true' : undefined}
                    onClick={() => {
                      playTap();
                      onChangeFilterState((prev) => ({ ...prev, selectedId: sign.id }));
                      setDetailLang(signSystem);
                      setShowCompare(false);
                      setShowGuidance(false);
                      if (!canSplit) setSheetOpen(true);
                    }}
                    className={`ks-focus-ring flex min-h-[60px] w-full items-center justify-between gap-3 rounded-panel border-2 px-4 py-3 text-left transition-colors ${
                      isSelected && canSplit
                        ? 'border-ks-primary-depth bg-ks-primary-soft'
                        : 'border-ks-border bg-ks-surface hover:bg-ks-surface-subtle'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-bold text-ks-ink">
                          {getSignPrimaryLabel(sign, signSystem)}
                        </span>
                        {isSaved && (
                          <Bookmark
                            className="h-3.5 w-3.5 shrink-0 fill-ks-primary-depth text-ks-primary-depth"
                            aria-label={copy.dictionary.savedWord}
                          />
                        )}
                      </div>
                      <div className="truncate text-xs font-medium text-ks-ink-secondary">
                        {getSignSecondaryLabel(sign, signSystem)} ·{' '}
                        {media.hasVideo
                          ? uiLanguage === 'en'
                            ? 'Video'
                            : 'มีวิดีโอ'
                          : uiLanguage === 'en'
                            ? 'Text guide'
                            : 'คำอธิบาย'}
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-ks-border bg-white text-ks-ink"
                    >
                      <Play className="h-4 w-4" />
                    </span>
                  </button>
                );
              })}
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
        onClose={() => setSheetOpen(false)}
        title={selectedSign ? getSignPrimaryLabel(selectedSign, detailLang) : ''}
        closeLabel={copy.common.close}
      >
        {selectedSign && renderDetailContent(selectedSign)}
      </BottomSheet>
    </div>
  );
};
