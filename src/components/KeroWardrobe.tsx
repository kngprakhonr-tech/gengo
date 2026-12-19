import React, { useState } from 'react';
import { Check, Lock, RotateCcw } from 'lucide-react';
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
import { FrogSticker } from './FrogSticker';

interface KeroWardrobeProps {
  open: boolean;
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
  onClose,
  companion,
  uiLanguage,
  reducedMotion,
  onEquipItem,
  onRestoreDefaults,
}) => {
  const [activeSlot, setActiveSlot] = useState<WardrobeSlot>('headwear');
  const [previewItem, setPreviewItem] = useState<WardrobeItemDef | null>(null);
  const [tilted, setTilted] = useState(false);

  const itemsInSlot = WARDROBE_ITEMS.filter((i) => i.slot === activeSlot);

  const previewEquipped = {
    ...companion.equipped,
    ...(previewItem ? { [previewItem.slot]: previewItem.id } : {}),
  };

  const previewBg = WARDROBE_ITEMS.find((i) => i.id === previewEquipped.background);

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

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={uiLanguage === 'en' ? "Kero's Wardrobe" : 'ตู้เสื้อผ้าของเคโระ'}
      closeLabel={uiLanguage === 'en' ? 'Close' : 'ปิด'}
      maxWidthClass="md600:max-w-2xl"
    >
      <div className="space-y-4">
        {/* Live Preview Stage with 8-deg CSS Perspective */}
        <div className="ks-wardrobe-stage flex flex-col items-center gap-3 rounded-panel border-2 border-ks-border bg-ks-canvas p-4">
          <div
            className={`ks-wardrobe-card flex w-full max-w-xs flex-col items-center rounded-panel border-2 border-ks-border p-4 ${
              tilted && !reducedMotion ? 'ks-wardrobe-tilted' : ''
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
            <div className="relative h-[136px] w-[136px]">
              {!reducedMotion ? (
                <div
                  className="h-[136px] w-[136px] overflow-hidden"
                  role="img"
                  aria-label={uiLanguage === 'en' ? 'Wardrobe preview of Kero' : 'ตัวอย่างชุดของเคโระ'}
                >
                  <img
                    src="/frogs/sprites/peace-sheet.webp"
                    alt=""
                    draggable={false}
                    className="ks-kero-sprite-wardrobe block h-[136px] max-w-none select-none"
                    style={{ width: 136 * 24 }}
                  />
                </div>
              ) : (
                <FrogSticker
                  name="peace"
                  size={136}
                  reducedMotion
                  alt={uiLanguage === 'en' ? 'Wardrobe preview of Kero' : 'ตัวอย่างชุดของเคโระ'}
                />
              )}
              <svg
                viewBox="0 0 136 136"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {previewEquipped.scarf === 'pink-scarf' && (
                  <g transform="translate(59, 86)">
                    <g className={reducedMotion ? undefined : 'ks-kero-scarf-wardrobe'}>
                      <path
                        d="M-24 0 Q0 10 24 0 Q26 8 0 14 Q-26 8 -24 0 Z"
                        fill="#F5A7AC"
                        stroke="#D67D84"
                        strokeWidth="2"
                      />
                      <path
                        d="M8 7 L18 22 L9 25 L2 9 Z"
                        fill="#F5A7AC"
                        stroke="#D67D84"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </g>
                  </g>
                )}
                {previewEquipped.scarf === 'leaf-scarf' && (
                  <g transform="translate(59, 86)">
                    <g className={reducedMotion ? undefined : 'ks-kero-scarf-wardrobe'}>
                      <path
                        d="M-23 0 Q0 9 23 0 Q24 7 0 13 Q-24 7 -23 0 Z"
                        fill="#6E9938"
                        stroke="#46681F"
                        strokeWidth="1.8"
                      />
                      <ellipse
                        cx="12"
                        cy="16"
                        rx="6"
                        ry="9"
                        transform="rotate(-18 12 16)"
                        fill="#95C459"
                        stroke="#46681F"
                        strokeWidth="1.8"
                      />
                    </g>
                  </g>
                )}
                {previewEquipped.pin === 'leaf-pin' && (
                  <g transform="translate(96, 98)">
                    <circle cx="0" cy="0" r="8" fill="#FFFDF8" stroke="#6E9938" strokeWidth="2" />
                    <path d="M-4 3 C-4 -3 3 -5 4 -4 C5 1 2 4 -4 3 Z" fill="#6E9938" />
                  </g>
                )}
                {previewEquipped.pin === 'star-pin' && (
                  <g transform="translate(96, 98)">
                    <circle cx="0" cy="0" r="8.5" fill="#FFE394" stroke="#B68B1E" strokeWidth="2" />
                    <path
                      d="M0 -5 L1.6 -1.5 L5.2 -1 L2.5 1.5 L3.2 5 L0 3.2 L-3.2 5 L-2.5 1.5 L-5.2 -1 L-1.6 -1.5 Z"
                      fill="#4A3406"
                    />
                  </g>
                )}
                {previewEquipped.headwear === 'hat-lily' && (
                  <g transform="translate(59, 34)">
                    <g className={reducedMotion ? undefined : 'ks-kero-hat-wardrobe'}>
                      <ellipse cx="0" cy="3" rx="18" ry="6" fill="#6E9938" stroke="#46681F" strokeWidth="1.8" />
                      <path d="M0 3 L10 -2 L3 6 Z" fill="#FFFDF8" />
                    </g>
                  </g>
                )}
                {previewEquipped.headwear === 'hat-sun' && (
                  <g transform="translate(59, 32)">
                    <g className={reducedMotion ? undefined : 'ks-kero-hat-wardrobe'}>
                      <ellipse cx="0" cy="6" rx="24" ry="6" fill="#FFE394" stroke="#B68B1E" strokeWidth="1.8" />
                      <path d="M-13 5 C-12 -5 12 -5 13 5 Z" fill="#FDE8A6" stroke="#B68B1E" strokeWidth="1.8" />
                      <path d="M-12 2 Q0 5 12 2" stroke="#F5A7AC" strokeWidth="3" fill="none" />
                    </g>
                  </g>
                )}
                {previewEquipped.headwear === 'hat-lotus' && (
                  <g transform="translate(59, 33)">
                    <g className={reducedMotion ? undefined : 'ks-kero-hat-wardrobe'}>
                      <path
                        d="M-10 6 C-13 -4 -4 -7 0 2 C4 -7 13 -4 10 6 Z"
                        fill="#F5A7AC"
                        stroke="#C55C65"
                        strokeWidth="1.8"
                      />
                      <path d="M-5 6 C-5 -6 5 -6 5 6 Z" fill="#FCE8E7" stroke="#C55C65" strokeWidth="1.8" />
                    </g>
                  </g>
                )}
              </svg>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {!reducedMotion && (
              <button
                type="button"
                aria-pressed={tilted}
                onClick={() => setTilted((v) => !v)}
                className="ks-focus-ring min-h-[40px] rounded-control border border-ks-border bg-ks-surface px-3 py-1 text-xs font-bold text-ks-ink"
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

            {previewItem && !companion.unlocked.includes(previewItem.id) && (
              <span className="rounded-control border border-ks-reward-depth bg-ks-reward-soft px-3 py-1 text-xs font-bold text-ks-reward-ink">
                {uiLanguage === 'en'
                  ? `Previewing locked item: ${previewItem.criteriaEn}`
                  : `ลองสวมตัวอย่าง (ยังไม่ปลดล็อก): ${previewItem.criteriaTh}`}
              </span>
            )}
          </div>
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
                className={`ks-focus-ring min-h-[44px] rounded-[8px] px-2 text-xs font-bold md600:text-sm ${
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
