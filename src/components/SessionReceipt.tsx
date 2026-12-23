import React from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Flower2,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { WARDROBE_ITEMS } from '../state/companionStore';
import { SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { getUiCopy } from '../utils/i18n';
import { SignSessionReceiptItem } from '../utils/learningSession';
import { DeferralReason } from '../utils/quizEngine';
import { getSignPrimaryLabel } from '../utils/signMedia';
import { ActionButton } from './ActionButton';
import { FrogSticker } from './FrogSticker';

interface SessionReceiptProps {
  kind: 'lesson' | 'review' | 'scenario';
  system: SignSystem;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  receipt: SignSessionReceiptItem[];
  signMap: Map<string, SignEntry>;
  lessonXp?: number;
  lessonGems?: number;
  completedFirstTime?: boolean;
  isPreviewOnlyLesson?: boolean;
  celebrationSkipped: boolean;
  onSkipCelebration: () => void;
  unlockedIds: string[];
  blossomSignLabels: string[];
  worldBackdropId: string | null;
  worldCompletedLevel: number | null;
  nextLessonTitle?: string | null;
  dueReviewCount: number;
  onStartNextLesson?: () => void;
  onStartDueReview?: () => void;
  onOpenPond?: () => void;
  onOpenWardrobe?: () => void;
  onPracticeSign?: (signId: string) => void;
  onClose: () => void;
}

function deferralReasonLabel(reason: DeferralReason | null, isEn: boolean): string {
  switch (reason) {
    case 'pending-review':
      return isEn ? 'Pending expert review' : 'รอตรวจทานเนื้อหา';
    case 'missing-media':
      return isEn ? 'No demonstration clip yet' : 'ยังไม่มีคลิปสาธิต';
    case 'media-failed':
      return isEn ? 'Clip failed to load' : 'โหลดคลิปไม่สำเร็จ';
    case 'insufficient-choices':
      return isEn ? 'Too few unique options' : 'ตัวเลือกไม่เพียงพอ';
    case 'catalog-removed':
      return isEn ? 'Entry updated' : 'รายการถูกปรับเปลี่ยน';
    case 'retry-cap-reached':
      return isEn ? 'Saved for later review' : 'เก็บไว้ลองอีกครั้งในรอบถัดไป';
    case 'user-deferred':
    default:
      return isEn ? 'Skipped for now' : 'พักไว้ก่อน';
  }
}

export const SessionReceipt: React.FC<SessionReceiptProps> = ({
  kind,
  system,
  uiLanguage,
  reducedMotion,
  receipt,
  signMap,
  lessonXp = 0,
  lessonGems = 0,
  completedFirstTime = false,
  isPreviewOnlyLesson = false,
  celebrationSkipped,
  onSkipCelebration,
  unlockedIds,
  blossomSignLabels,
  worldBackdropId,
  worldCompletedLevel,
  nextLessonTitle,
  dueReviewCount,
  onStartNextLesson,
  onStartDueReview,
  onOpenPond,
  onOpenWardrobe,
  onPracticeSign,
  onClose,
}) => {
  const isEn = uiLanguage === 'en';
  const copy = getUiCopy(uiLanguage);

  const indCount = receipt.filter((r) => r.outcome === 'independent').length;
  const astCount = receipt.filter((r) => r.outcome === 'assisted').length;
  const obsCount = receipt.filter((r) => r.outcome === 'observed').length;
  const defCount = receipt.filter((r) => r.outcome === 'deferred').length;
  const allRemovedUnseen =
    receipt.length > 0 &&
    receipt.every((r) => r.deferredReason === 'catalog-removed' && !r.observed);
  const hasUsableActivity = receipt.some(
    (r) => r.outcome !== 'deferred' || r.observed
  );

  const firstAssistedSign = receipt.find(
    (r) => r.outcome === 'assisted' && signMap.has(r.signId)
  )?.signId;
  const mirrorTargetSignId =
    firstAssistedSign ?? receipt.find((r) => signMap.has(r.signId))?.signId;
  const hasBlossom = blossomSignLabels.length > 0;

  return (
    <div
      data-session-receipt="true"
      className="flex w-full min-w-0 flex-col items-center rounded-panel border-2 border-ks-border bg-ks-surface p-[12px] text-center ks-step-enter"
    >
      {/* Compact Celebration (skipped cleanly under reduced motion or skip button) */}
      {completedFirstTime && !celebrationSkipped && !reducedMotion && kind === 'lesson' && !isPreviewOnlyLesson ? (
        <div className="relative flex w-full max-w-xs flex-col items-center">
          <svg viewBox="0 0 240 100" className="h-auto w-48" aria-hidden="true">
            <ellipse cx="120" cy="76" rx="86" ry="18" fill="#BCE7ED" fillOpacity="0.8" />
            <g className="ks-celebration-pad">
              <ellipse cx="120" cy="74" rx="56" ry="12" fill="#7AC143" stroke="#558E29" strokeWidth="2.5" />
            </g>
          </svg>
          <div className="-mt-24 mb-1">
            <FrogSticker
              name={hasBlossom ? 'heart-beam' : 'hero'}
              size={88}
              preferStatic={false}
              reducedMotion={false}
              className="ks-hop-reward"
            />
          </div>
          <button
            type="button"
            onClick={onSkipCelebration}
            className="ks-focus-ring min-h-[36px] rounded-control px-3 text-xs font-bold text-ks-ink-secondary hover:bg-ks-surface-subtle"
          >
            {isEn ? 'Skip animation' : 'ข้ามแอนิเมชัน'}
          </button>
        </div>
      ) : (
        <FrogSticker
          name={hasBlossom ? 'heart-beam' : 'peace'}
          size={76}
          preferStatic
          reducedMotion={reducedMotion}
        />
      )}

      <h1 className="mt-2 max-w-full break-words [overflow-wrap:anywhere] text-2xl font-bold leading-snug text-ks-ink">
        {allRemovedUnseen
          ? isEn
            ? "This lesson's items were updated"
            : 'รายการบทเรียนนี้ถูกปรับเปลี่ยนแล้ว'
          : kind === 'review'
            ? isEn
              ? 'Review summary'
              : 'สรุปผลการทบทวน'
            : kind === 'scenario'
              ? isEn
                ? 'Scenario observation complete'
                : 'สังเกตลำดับสถานการณ์แล้ว'
              : isPreviewOnlyLesson
                ? isEn
                  ? 'Preview complete (unscored)'
                  : 'ดูบทเรียนประกอบแล้ว (ไม่นับคะแนน)'
                : isEn
                  ? 'Session summary'
                  : 'สรุปผลการฝึกครั้งนี้'}
      </h1>

      {allRemovedUnseen && (
        <p className="mt-1 max-w-full break-words text-sm text-ks-ink-secondary">
          {isEn
            ? 'No score, exposure, or reward was added for removed items.'
            : 'ระบบไม่นับคะแนน การดูท่า หรือรางวัลสำหรับรายการที่ถูกนำออกแล้ว'}
        </p>
      )}

      <p className="mt-1 flex max-w-full flex-wrap justify-center gap-x-2 gap-y-0.5 text-sm font-medium text-ks-ink-secondary tabular-nums">
        <span className="break-words">
          {isEn ? `Independent ${indCount}` : `จำได้เอง ${indCount}`}
        </span>
        <span aria-hidden="true">·</span>
        <span className="break-words">
          {isEn ? `Assisted ${astCount}` : `ใช้ตัวช่วย ${astCount}`}
        </span>
        <span aria-hidden="true">·</span>
        <span className="break-words">
          {isEn ? `Observed ${obsCount}` : `สังเกตแล้ว ${obsCount}`}
        </span>
        <span aria-hidden="true">·</span>
        <span className="break-words">
          {isEn ? `Deferred ${defCount}` : `ยังไม่ประเมิน ${defCount}`}
        </span>
      </p>

      {/* Receipt FIRST — per-sign learning outcomes before any balances */}
      <ul
        aria-label={isEn ? 'Per-sign learning outcomes' : 'ผลการเรียนรู้รายคำ'}
        className="mt-4 w-full space-y-2.5 text-left"
      >
        {receipt.map((item) => {
          const entry = signMap.get(item.signId);
          const label = entry
            ? getSignPrimaryLabel(entry, system)
            : isEn
              ? 'Removed sign item'
              : 'รายการคำศัพท์ที่ถูกนำออกแล้ว';

          const badgeMeta =
            item.outcome === 'independent'
              ? {
                  text: item.wasDueReview
                    ? isEn
                      ? 'Independent (delayed recall)'
                      : 'จำได้เอง (ทบทวนตามกำหนด)'
                    : copy.learn.independentLabel,
                  cls: 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink',
                  Icon: CheckCircle2,
                }
              : item.outcome === 'assisted'
                ? {
                    text: copy.learn.assistedLabel,
                    cls: 'border-ks-reward-depth bg-ks-reward-soft text-ks-reward-ink',
                    Icon: HelpCircle,
                  }
                : item.outcome === 'observed'
                  ? {
                      text: copy.learn.observedLabel,
                      cls: 'border-ks-border-strong bg-ks-surface-subtle text-ks-ink',
                      Icon: Eye,
                    }
                  : {
                      text: copy.learn.deferredLabel,
                      cls: 'border-ks-border bg-white text-ks-ink-secondary',
                      Icon: Clock,
                    };

          const Icon = badgeMeta.Icon;

          return (
            <li
              key={item.signId}
              data-receipt-sign={item.signId}
              data-receipt-outcome={item.outcome}
              className="flex flex-wrap items-start justify-between gap-2 rounded-control border-2 border-ks-border bg-ks-canvas p-3"
            >
              <div className="min-w-0 max-w-full basis-[160px] flex-1">
                <div className="break-words text-base font-bold text-ks-ink">{label}</div>
                <div className="mt-0.5 space-y-0.5 break-words [overflow-wrap:anywhere] text-xs font-medium text-ks-ink-secondary">
                  {item.outcome === 'assisted' && (
                    <p>
                      {item.wrongAttempts > 0
                        ? isEn
                          ? `Checked ${item.wrongAttempts} miss(es) before correct pick`
                          : `ลองตอบ ${item.wrongAttempts} ครั้งก่อนเลือกถูก`
                        : isEn
                          ? 'Completed with hint/unsure support'
                          : 'ตอบถูกหลังจากใช้คำใบ้หรือกดยังไม่แน่ใจ'}
                    </p>
                  )}
                  {item.outcome === 'deferred' && (
                    <p>
                      {deferralReasonLabel(item.deferredReason, isEn)}
                      {item.observed
                        ? isEn
                          ? ' · Observed'
                          : ' · ดูท่าแล้ว'
                        : ''}
                    </p>
                  )}
                  {item.nextIntervalDays !== undefined && item.nextIntervalDays > 0 && (
                    <p className="tabular-nums">
                      {isEn
                        ? `Next check in ${item.nextIntervalDays} day(s)`
                        : `แนะนำทบทวนอีกครั้งในอีก ${item.nextIntervalDays} วัน`}
                    </p>
                  )}
                  {item.blossomOpened && (
                    <p className="font-bold text-ks-correction-ink">
                      {isEn ? 'Lotus blossom opened' : 'ดอกบัวคำนี้บานที่สระแล้ว'}
                    </p>
                  )}
                </div>
              </div>

              <span
                className={`inline-flex max-w-full items-center gap-1 whitespace-normal break-words rounded-md border px-2.5 py-1 text-left text-xs font-bold ${badgeMeta.cls}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{badgeMeta.text}</span>
              </span>
            </li>
          );
        })}
      </ul>

      {/* Newly bloomed flowers summary */}
      {hasBlossom && (
        <div className="mt-3 flex w-full items-center gap-2.5 rounded-control border-2 border-ks-primary-depth bg-ks-primary-soft px-3.5 py-2.5 text-left text-sm font-bold text-ks-ink">
          <Flower2 className="h-5 w-5 shrink-0 text-ks-correction-ink" aria-hidden="true" />
          <span>
            {isEn
              ? `Lotus blossom opened for: ${blossomSignLabels.join(', ')}`
              : `ดอกบัวบานที่สระเคโระแล้ว: ${blossomSignLabels.join(', ')}`}
          </span>
        </div>
      )}

      {/* Newly unlocked items */}
      {unlockedIds.length > 0 && (
        <div className="mt-3 w-full rounded-control border-2 border-ks-reward-depth bg-ks-reward-soft px-3.5 py-2 text-sm font-bold text-ks-reward-ink">
          {isEn ? 'Unlocked:' : 'ปลดล็อกใหม่:'}{' '}
          {unlockedIds
            .map((id) => {
              const def = WARDROBE_ITEMS.find((i) => i.id === id);
              return def ? (isEn ? def.nameEn : def.nameTh) : id;
            })
            .join(', ')}
        </div>
      )}

      {/* World Completed Backdrop Reveal */}
      {worldBackdropId && (() => {
        const bd = WARDROBE_ITEMS.find((i) => i.id === worldBackdropId);
        if (!bd) return null;
        return (
          <div className="mt-3 w-full overflow-hidden rounded-panel border-2 border-ks-reward-depth bg-ks-reward-soft text-left">
            {bd.worldMapImage && (
              <img
                src={bd.worldMapImage}
                alt={isEn ? bd.nameEn : bd.nameTh}
                width={384}
                height={96}
                className="h-24 w-full object-cover"
              />
            )}
            <div className="space-y-2 p-3">
              <div className="text-xs font-bold text-ks-reward-ink">
                {isEn
                  ? `LV ${worldCompletedLevel} activity complete`
                  : `ทำครบทุกบทใน LV ${worldCompletedLevel} แล้ว`}
              </div>
              <div className="text-base font-bold text-ks-ink">
                {isEn ? bd.nameEn : bd.nameTh}
              </div>
              {onOpenWardrobe && (
                <ActionButton variant="reward" fullWidth onClick={onOpenWardrobe}>
                  {isEn ? 'Open wardrobe backdrop' : 'เปิดตู้เสื้อผ้าเปลี่ยนฉาก'}
                </ActionButton>
              )}
            </div>
          </div>
        );
      })()}

      {/* Secondary Activity Credits (strictly separated from recognition claims; hidden when no usable items remain) */}
      {kind === 'lesson' && hasUsableActivity && (
        <div className="mt-4 w-full min-w-0 space-y-1.5 border-t border-ks-border pt-3">
          <p className="break-words [overflow-wrap:anywhere] text-xs font-semibold text-ks-ink-secondary">
            {isPreviewOnlyLesson
              ? isEn
                ? 'One-time preview visit credit (unscored — 0 signs assessed)'
                : 'แต้มกิจกรรมเข้าชมครั้งเดียว (ดูประกอบ ยังไม่ประเมินผลจำท่า)'
              : isEn
                ? 'One-time activity credit (separate from sign recognition)'
                : 'คะแนนกิจกรรมครั้งเดียว (แยกจากผลจำท่าภาษามือ)'}
          </p>
          <div className="grid w-full grid-cols-1 gap-2 min-[380px]:grid-cols-2">
            <div className="min-w-0 break-words [overflow-wrap:anywhere] rounded-control border border-ks-border bg-ks-reward-soft p-2.5 text-sm font-bold text-ks-reward-ink tabular-nums">
              {completedFirstTime
                ? `+${lessonXp} XP`
                : isEn
                  ? '+0 XP (Repeat)'
                  : '+0 XP (ฝึกซ้ำ)'}
            </div>
            <div className="min-w-0 break-words [overflow-wrap:anywhere] rounded-control border border-ks-border bg-ks-correction-soft p-2.5 text-sm font-bold text-ks-correction-ink tabular-nums">
              {completedFirstTime
                ? `+${lessonGems} ${copy.common.gemsUnit}`
                : `+0 ${copy.common.gemsUnit}`}
            </div>
          </div>
        </div>
      )}

      {/* Clear Next Actions */}
      <div className="mt-5 flex w-full flex-col gap-2.5">
        {hasBlossom && onOpenPond && (
          <ActionButton variant="reward" fullWidth onClick={onOpenPond}>
            <Flower2 className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? "See blossom at Kero's pond" : 'ไปดูดอกบัวที่สระเคโระ'}</span>
          </ActionButton>
        )}

        {kind !== 'review' && dueReviewCount > 0 && onStartDueReview && (
          <ActionButton variant="reward" fullWidth onClick={onStartDueReview}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{copy.learn.reviewDue(dueReviewCount)}</span>
          </ActionButton>
        )}

        {kind === 'lesson' && nextLessonTitle && onStartNextLesson && (
          <ActionButton variant="primary" fullWidth onClick={onStartNextLesson}>
            {isEn ? `Next: ${nextLessonTitle}` : `ไปต่อ: ${nextLessonTitle}`}
          </ActionButton>
        )}

        {mirrorTargetSignId && onPracticeSign && (
          <ActionButton
            variant="secondary"
            fullWidth
            onClick={() => onPracticeSign(mirrorTargetSignId)}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>
              {firstAssistedSign
                ? isEn
                  ? 'Practice assisted sign in mirror'
                  : 'ฝึกคำที่ใช้ตัวช่วยในกระจก'
                : copy.learn.practiceInMirror}
            </span>
          </ActionButton>
        )}

        <ActionButton
          variant={kind === 'lesson' && nextLessonTitle && onStartNextLesson ? 'secondary' : 'primary'}
          fullWidth
          onClick={onClose}
        >
          {isEn ? 'Back to map' : 'กลับไปหน้าบทเรียน'}
        </ActionButton>
      </div>
    </div>
  );
};
