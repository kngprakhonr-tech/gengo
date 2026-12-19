import React, { useId } from 'react';
import { XCircle } from 'lucide-react';
import { SignEntry, SignSystem, UiLanguage } from '../types/sign';
import { getSignPrimaryLabel } from '../utils/signMedia';
import { ActionButton } from './ActionButton';

interface ChoiceGroupProps {
  options: SignEntry[];
  system: SignSystem;
  uiLanguage: UiLanguage;
  selectedId: string | null;
  status: 'idle' | 'correct' | 'wrong';
  onSelect: (id: string) => void;
  onSubmit: () => void;
  submitLabel: string;
}

export const ChoiceGroup: React.FC<ChoiceGroupProps> = ({
  options,
  system,
  uiLanguage,
  selectedId,
  status,
  onSelect,
  onSubmit,
  submitLabel,
}) => {
  const groupName = useId();

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2.5">
        <legend className="sr-only">
          {uiLanguage === 'en' ? 'Choose the matching sign meaning' : 'เลือกความหมายที่ตรงกับท่าภาษามือ'}
        </legend>

        <div className="grid grid-cols-1 gap-2.5 md600:grid-cols-2">
          {options.map((opt) => {
            const label = getSignPrimaryLabel(opt, system);
            const checked = selectedId === opt.id;
            const isWrong = checked && status === 'wrong';
            const isCorrect = checked && status === 'correct';

            return (
              <label
                key={opt.id}
                className={`relative flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-control border-2 px-4 py-3 text-base font-bold transition-colors focus-within:outline focus-within:outline-[3px] focus-within:outline-ks-focus focus-within:outline-offset-2 ${
                  isWrong
                    ? 'border-dashed border-ks-correction-depth bg-ks-correction-soft text-ks-correction-ink'
                    : isCorrect
                      ? 'ks-choice-settle border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                      : checked
                        ? 'border-ks-primary-depth bg-ks-primary-soft text-ks-ink'
                        : 'border-ks-border bg-ks-surface text-ks-ink hover:bg-ks-surface-subtle'
                }`}
              >
                <input
                  type="radio"
                  name={groupName}
                  value={opt.id}
                  checked={checked}
                  disabled={status === 'correct'}
                  onChange={() => onSelect(opt.id)}
                  className="sr-only"
                />

                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      isWrong
                        ? 'border-ks-correction-depth bg-ks-correction-ink text-white'
                        : checked
                          ? 'border-ks-primary-depth bg-ks-primary-depth'
                          : 'border-ks-border-strong bg-white'
                    }`}
                  >
                    {checked && !isWrong && (
                      <span className="h-2 w-2 rounded-full bg-white" />
                    )}
                  </span>
                  <span className="min-w-0 break-words leading-6">{label}</span>
                </span>

                {isWrong && (
                  <XCircle
                    className="h-5 w-5 shrink-0 text-ks-correction-ink"
                    aria-hidden="true"
                  />
                )}
                {isCorrect && (
                  <svg
                    viewBox="0 0 24 24"
                    className="h-6 w-6 shrink-0 text-ks-primary-depth"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.4" fill="#ECF6DD" />
                    <path
                      d="M7.5 12.5 L10.8 15.6 L16.8 9"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="ks-check-draw"
                    />
                  </svg>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      {status !== 'correct' && status !== 'wrong' && (
        <ActionButton
          variant="primary"
          fullWidth
          disabled={!selectedId}
          onClick={onSubmit}
        >
          {submitLabel}
        </ActionButton>
      )}
    </div>
  );
};
