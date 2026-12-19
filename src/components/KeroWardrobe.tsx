import React, { Suspense, lazy, useEffect, useId, useMemo, useState } from 'react';
import { Box, Check, Lock, RotateCcw } from 'lucide-react';
import {
  CompanionState,
  WARDROBE_ITEMS,
  WardrobeItemDef,
  WardrobeSlot,
} from '../state/companionStore';
import { UiLanguage } from '../types/sign';
import { playTap } from '../utils/soundFx';
import { ActionButton } from './ActionButton';
import { BottomSheet } from './BottomSheet';
import { KeroRig } from './KeroRig';

const Lazy3DViewer = lazy(() => import('./KeroWardrobe3DViewer'));

type Wearable3DId =
  | 'hat-lily'
  | 'hat-sun'
  | 'hat-lotus'
  | 'leaf-scarf'
  | 'pink-scarf'
  | 'leaf-pin'
  | 'star-pin';

function isWearable3D(id: string | null | undefined): id is Wearable3DId {
  return (
    id === 'hat-lily' ||
    id === 'hat-sun' ||
    id === 'hat-lotus' ||
    id === 'leaf-scarf' ||
    id === 'pink-scarf' ||
    id === 'leaf-pin' ||
    id === 'star-pin'
  );
}

interface KeroWardrobeProps {
  open: boolean;
  initialSlot?: WardrobeSlot;
  onClose: () => void;
  companion: CompanionState;
  uiLanguage: UiLanguage;
  reducedMotion: boolean;
  onEquipItem: (slot: WardrobeSlot, itemId: string | null) => void;
  onRestoreDefaults: () => void;
}

const SLOTS: { id: WardrobeSlot; labelTh: string; labelEn: string }[] = [
  { id: 'headwear', labelTh: 'หมวก', labelEn: 'Headwear' },
  { id: 'scarf', labelTh: 'ผ้าพันคอ', labelEn: 'Scarf' },
  { id: 'pin', labelTh: 'เข็มกลัด', labelEn: 'Pin' },
  { id: 'background', labelTh: 'ฉากสระ', labelEn: 'Backdrop' },
];

export const KeroWardrobe: React.FC<KeroWardrobeProps> = ({
  open,
  initialSlot = 'headwear',
  onClose,
  companion,
  uiLanguage,
  reducedMotion,
  onEquipItem,
  onRestoreDefaults,
}) => {
  const clipId = `ks-wardrobe-kero-${useId().replace(/:/g, '')}`;
  const [activeSlot, setActiveSlot] = useState<WardrobeSlot>(initialSlot);
  const [previewItem, setPreviewItem] = useState<WardrobeItemDef | null>(null);
  const [tilted, setTilted] = useState(false);
  const [viewMode3D, setViewMode3D] = useState(false);

  // Reset transient preview & 3D state cleanly on open/close without affecting stored outfit
  useEffect(() => {
    if (open) {
      setActiveSlot(initialSlot);
      setPreviewItem(null);
      setViewMode3D(false);
      setTilted(false);
    } else {
      setPreviewItem(null);
      setViewMode3D(false);
      setTilted(false);
    }
  }, [open, initialSlot]);

  const itemsInSlot = WARDROBE_ITEMS.filter((i) => i.slot === activeSlot);

  const previewEquipped = {
    ...companion.equipped,
    ...(previewItem ? { [previewItem.slot]: previewItem.id } : {}),
  };

  const previewBg = WARDROBE_ITEMS.find((i) => i.id === previewEquipped.background);

  // Choose active wearable for the procedural 3D diorama inspector
  const active3DItemId: Wearable3DId = useMemo(() => {
    if (previewItem && isWearable3D(previewItem.id)) return previewItem.id;
    const slotCurrent = activeSlot !== 'background' ? previewEquipped[activeSlot] : null;
    if (isWearable3D(slotCurrent)) return slotCurrent;
    if (isWearable3D(previewEquipped.headwear)) return previewEquipped.headwear;
    if (isWearable3D(previewEquipped.scarf)) return previewEquipped.scarf;
    if (isWearable3D(previewEquipped.pin)) return previewEquipped.pin;
    return 'hat-lily';
  }, [previewItem, activeSlot, previewEquipped]);

  const active3DDef = WARDROBE_ITEMS.find((i) => i.id === active3DItemId);
  const active3DLocked = !companion.unlocked.includes(active3DItemId);

  const handleSelectItem = (item: WardrobeItemDef) => {
    playTap();
    const isUnlocked = companion.unlocked.includes(item.id);
    setPreviewItem(item);
    if (isUnlocked) {
      const currentlyEquipped = companion.equipped[item.slot] === item.id;
      if (currentlyEquipped && item.slot !== 'background') {
        onEquipItem(item.slot, null);
        setPreviewItem(null);
      } else {
        onEquipItem(item.slot, item.id);
      }
    }
  };

  // Shared 2D Kero preview card (also serves as graceful fallback if WebGL is unavailable)
  const preview2DCard = (
    <div
      className={`ks-wardrobe-card flex w-full max-w-xs flex-col items-center rounded-panel border-2 border-ks-border p-4 ${
        tilted && !reducedMotion && !viewMode3D ? 'ks-wardrobe-tilted' : ''
      }`}
      style={
        previewBg?.worldMapImage
          ? {
              backgroundImage: `linear-gradient(to bottom, rgba(255,253,248,0.45), rgba(242,247,234,0.8)), url(${previewBg.worldMapImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : { backgroundColor: '#EEF6E3' }
      }
    >
      <div className="relative flex h-[156px] w-[156px] items-center justify-center">
        <svg
          viewBox="-70 -84 140 110"
          className="block h-full w-full"
          role="img"
          aria-label={uiLanguage === 'en' ? 'Wardrobe preview of Kero' : 'ตัวอย่างชุดของเคโระ'}
        >
          <KeroRig
            variant="wardrobe"
            pose="idle"
            equipped={previewEquipped}
            reducedMotion={reducedMotion}
            paused={!open}
            clipId={clipId}
            transform="translate(0, 14)"
            scale={1.12}
          />
        </svg>
      </div>
    </div>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={uiLanguage === 'en' ? "Kero's Wardrobe" : 'ตู้เสื้อผ้าของเคโระ'}
      closeLabel={uiLanguage === 'en' ? 'Close' : 'ปิด'}
      maxWidthClass="md600:max-w-2xl"
    >
      <div className="space-y-4">
        {/* Live Preview Stage: 2D pose fit OR lazy-loaded procedural 3D diorama */}
        <div className="ks-wardrobe-stage flex flex-col items-center gap-3 rounded-panel border-2 border-ks-border bg-ks-canvas p-4">
          {viewMode3D ? (
            <Suspense
              fallback={
                <div
                  role="status"
                  className="flex h-[220px] w-full max-w-xs items-center justify-center rounded-panel border-2 border-ks-border bg-ks-surface text-sm font-bold text-ks-ink"
                >
                  {uiLanguage === 'en' ? 'Loading 3D view…' : 'กำลังโหลดมุมมอง 3 มิติ…'}
                </div>
              }
            >
              <Lazy3DViewer
                itemId={active3DItemId}
                itemName={
                  active3DDef
                    ? uiLanguage === 'en'
                      ? active3DDef.nameEn
                      : active3DDef.nameTh
                    : active3DItemId
                }
                backdropId={previewEquipped.background}
                isLocked={active3DLocked}
                uiLanguage={uiLanguage}
                reducedMotion={reducedMotion}
                fallback2D={preview2DCard}
              />
            </Suspense>
          ) : (
            preview2DCard
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              aria-pressed={viewMode3D}
              onClick={() => {
                playTap();
                setViewMode3D((v) => !v);
              }}
              className={`ks-focus-ring inline-flex min-h-[48px] items-center gap-1.5 rounded-control border-2 px-3.5 py-1.5 text-xs font-bold transition-colors ${
                viewMode3D
                  ? 'border-ks-primary-depth bg-ks-primary text-ks-primary-ink'
                  : 'border-ks-reward-depth bg-ks-reward-soft text-ks-reward-ink hover:bg-ks-reward'
              }`}
            >
              <Box className="h-4 w-4" aria-hidden="true" />
              <span>
                {viewMode3D
                  ? uiLanguage === 'en'
                    ? '2D fit view'
                    : 'ดูแบบ 2 มิติ'
                  : uiLanguage === 'en'
                    ? 'View in 3D'
                    : 'ดูแบบ 3 มิติ'}
              </span>
            </button>

            {!viewMode3D && !reducedMotion && (
              <button
                type="button"
                aria-pressed={tilted}
                onClick={() => setTilted((v) => !v)}
                className="ks-focus-ring min-h-[48px] rounded-control border border-ks-border bg-ks-surface px-3 py-1 text-xs font-bold text-ks-ink"
              >
                {tilted
                  ? uiLanguage === 'en'
                    ? 'Front view'
                    : 'มุมตรง'
                  : uiLanguage === 'en'
                    ? 'Angle preview (8°)'
                    : 'เอียงดูมุม 8°'}
              </button>
            )}
          </div>

          {previewItem && !companion.unlocked.includes(previewItem.id) && (
            <span className="rounded-control border border-ks-reward-depth bg-ks-reward-soft px-3 py-1.5 text-center text-xs font-bold text-ks-reward-ink">
              {uiLanguage === 'en'
                ? `Previewing locked item: ${previewItem.criteriaEn}`
                : `ลองสวมตัวอย่าง (ยังไม่ปลดล็อก): ${previewItem.criteriaTh}`}
            </span>
          )}
        </div>

        {/* Slot Tabs */}
        <div
          role="tablist"
          aria-label={uiLanguage === 'en' ? 'Wardrobe slots' : 'หมวดหมู่เครื่องแต่งกาย'}
          className="grid grid-cols-4 gap-1.5 rounded-control border-2 border-ks-border bg-ks-surface-subtle p-1"
        >
          {SLOTS.map((slot) => {
            const active = activeSlot === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playTap();
                  setActiveSlot(slot.id);
                  setPreviewItem(null);
                }}
                className={`ks-focus-ring min-h-[48px] rounded-[8px] px-2 text-xs font-bold md600:text-sm ${
                  active
                    ? 'bg-ks-primary text-ks-primary-ink'
                    : 'text-ks-ink-secondary hover:bg-white/60'
                }`}
              >
                {uiLanguage === 'en' ? slot.labelEn : slot.labelTh}
              </button>
            );
          })}
        </div>

        {/* Slot Items */}
        <div className="space-y-2">
          {itemsInSlot.map((item) => {
            const unlocked = companion.unlocked.includes(item.id);
            const equipped = companion.equipped[item.slot] === item.id;
            const previewing = previewItem?.id === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectItem(item)}
                className={`ks-focus-ring flex min-h-[60px] w-full items-center justify-between gap-3 rounded-panel border-2 px-4 py-3 text-left transition-colors ${
                  equipped
                    ? 'border-ks-primary-depth bg-ks-primary-soft'
                    : previewing
                      ? 'border-ks-reward-depth bg-ks-reward-soft'
                      : 'border-ks-border bg-white hover:bg-ks-surface-subtle'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-ks-ink">
                      {uiLanguage === 'en' ? item.nameEn : item.nameTh}
                    </span>
                    {!unlocked && (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-ks-ink-muted" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs font-medium text-ks-ink-secondary">
                    {uiLanguage === 'en' ? item.criteriaEn : item.criteriaTh}
                  </p>
                </div>

                <span className="shrink-0 rounded-control border border-ks-border bg-ks-surface px-3 py-1 text-xs font-bold text-ks-ink">
                  {equipped ? (
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5 text-ks-primary-depth" aria-hidden="true" />
                      {uiLanguage === 'en' ? 'Equipped' : 'สวมอยู่'}
                    </span>
                  ) : unlocked ? (
                    uiLanguage === 'en' ? 'Equip' : 'สวมใส่'
                  ) : (
                    uiLanguage === 'en' ? 'Try on' : 'ลองสวม'
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          <ActionButton
            variant="secondary"
            onClick={() => {
              playTap();
              setPreviewItem(null);
              onRestoreDefaults();
            }}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{uiLanguage === 'en' ? 'Restore defaults' : 'คืนค่าเริ่มต้น'}</span>
          </ActionButton>

          <ActionButton variant="primary" className="sm:flex-1" onClick={onClose}>
            {uiLanguage === 'en' ? 'Done' : 'เสร็จสิ้น'}
          </ActionButton>
        </div>
      </div>
    </BottomSheet>
  );
};
