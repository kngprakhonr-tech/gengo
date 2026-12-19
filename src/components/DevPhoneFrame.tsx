import React, { useEffect, useMemo, useState } from 'react';
import { Maximize2, Signal, Smartphone, Wifi } from 'lucide-react';

interface DevicePreset {
  id: 'se' | 'iphone' | 'promax' | 'ipad';
  label: string;
  width: number;
  height: number;
  isPhone: boolean;
}

const DEVICE_PRESETS: DevicePreset[] = [
  { id: 'se', label: 'iPhone SE', width: 320, height: 568, isPhone: true },
  { id: 'iphone', label: 'iPhone', width: 375, height: 812, isPhone: true },
  { id: 'promax', label: 'iPhone Max', width: 430, height: 932, isPhone: true },
  { id: 'ipad', label: 'iPad', width: 768, height: 1024, isPhone: false },
];

interface DevPhoneFrameProps {
  children: React.ReactNode;
}

/**
 * Dev-only device simulator (guarded by import.meta.env.DEV in main.tsx).
 * Renders the app inside a true-viewport iframe so responsive breakpoints
 * match real iPhone/iPad CSS dimensions exactly. Stripped from production builds.
 */
export const DevPhoneFrame: React.FC<DevPhoneFrameProps> = ({ children }) => {
  const [enabled, setEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 600 : true
  );
  const [presetId, setPresetId] = useState<DevicePreset['id']>('iphone');
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [iosTime, setIosTime] = useState<string>(() =>
    new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIosTime(
        new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
      );
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const iframeSrc = useMemo(() => {
    if (typeof window === 'undefined') return '/?raw=1';
    const url = new URL(window.location.href);
    url.searchParams.set('raw', '1');
    return url.toString();
  }, []);

  if (!enabled) {
    return (
      <>
        {children}
        <button
          type="button"
          onClick={() => setEnabled(true)}
          className="ks-focus-ring fixed right-4 bottom-20 z-50 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 border-[#DCE6CE] bg-white/95 px-3.5 py-2 text-xs font-bold text-[#2C3424] shadow-lg hover:bg-[#F1F9E4]"
        >
          <Smartphone className="h-4 w-4 text-[#6E9938]" aria-hidden="true" />
          <span>จำลอง iPhone</span>
        </button>
      </>
    );
  }

  const preset = DEVICE_PRESETS.find((p) => p.id === presetId) ?? DEVICE_PRESETS[1];
  const bezelPad = 11;
  const chromeTop = preset.isPhone ? 40 : 0;
  const chromeBottom = preset.isPhone ? 18 : 0;
  const screenWidth = preset.width;
  const screenHeight = preset.height + chromeTop + chromeBottom;
  const frameOuterW = screenWidth + bezelPad * 2;
  const frameOuterH = screenHeight + bezelPad * 2;
  const scale = Math.min(
    1,
    Math.max(0.45, Math.min((viewport.w - 32) / frameOuterW, (viewport.h - 92) / frameOuterH))
  );

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#E6F1D8] via-[#F2F7EA] to-[#FCEEEB] p-3">
      {/* Compact Dev Controls Bar */}
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-center gap-1.5 rounded-full border-2 border-[#DCE6CE] bg-white/95 px-3 py-1.5 shadow-sm">
        {DEVICE_PRESETS.map((p) => {
          const active = p.id === preset.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPresetId(p.id)}
              className={`ks-focus-ring min-h-[32px] rounded-full px-3 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#95C459] text-[#2C3424]'
                  : 'text-[#48563C] hover:bg-[#EEF5E4]'
              }`}
            >
              {p.label}
            </button>
          );
        })}

        <span className="mx-1 hidden h-4 w-px bg-[#DCE6CE] sm:inline-block" aria-hidden="true" />
        <span className="rounded-full bg-[#EEF5E4] px-2.5 py-1 text-[11px] font-bold text-[#48563C] tabular-nums">
          {preset.width} × {preset.height} · Dev only
        </span>

        <button
          type="button"
          onClick={() => setEnabled(false)}
          className="ks-focus-ring inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DCE6CE] bg-white px-2.5 text-xs font-bold text-[#2C3424] hover:bg-[#EEF5E4]"
        >
          <Maximize2 className="h-3.5 w-3.5 text-[#6E9938]" aria-hidden="true" />
          <span>เต็มจอ</span>
        </button>
      </div>

      {/* Scaled Device Slot */}
      <div
        className="relative flex items-center justify-center"
        style={{
          width: Math.round(frameOuterW * scale),
          height: Math.round(frameOuterH * scale),
        }}
      >
        <div
          className={`relative shrink-0 bg-[#1c1c1e] p-[11px] shadow-[0_30px_80px_rgba(0,0,0,0.28)] ring-2 ring-[#3a3a3c] ${
            preset.isPhone ? 'rounded-[52px]' : 'rounded-[34px]'
          }`}
          style={{
            width: frameOuterW,
            height: frameOuterH,
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
        >
          {preset.isPhone && (
            <>
              <div className="pointer-events-none absolute top-28 -left-[4px] h-7 w-[4px] rounded-l bg-[#2c2c2e]" />
              <div className="pointer-events-none absolute top-40 -left-[4px] h-12 w-[4px] rounded-l bg-[#2c2c2e]" />
              <div className="pointer-events-none absolute top-56 -left-[4px] h-12 w-[4px] rounded-l bg-[#2c2c2e]" />
              <div className="pointer-events-none absolute top-44 -right-[4px] h-16 w-[4px] rounded-r bg-[#2c2c2e]" />
            </>
          )}

          <div
            className={`flex flex-col overflow-hidden bg-[#F2F7EA] ${
              preset.isPhone ? 'rounded-[42px]' : 'rounded-[24px]'
            }`}
            style={{ width: screenWidth, height: screenHeight }}
          >
            {preset.isPhone && (
              <div className="relative flex h-[40px] shrink-0 items-center justify-between bg-[#F2F7EA] px-6 text-[12px] font-extrabold text-[#1c1c1e] select-none">
                <span className="tabular-nums">{iosTime}</span>
                <div className="absolute top-2 left-1/2 h-[22px] w-[88px] -translate-x-1/2 rounded-full bg-[#1c1c1e]" />
                <div className="flex items-center gap-1">
                  <Signal className="h-3.5 w-3.5" aria-hidden="true" />
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="ml-0.5 inline-flex h-[11px] w-[20px] items-center rounded-[3px] border border-[#1c1c1e] p-[1px]">
                    <span className="block h-full w-4/5 rounded-[1.5px] bg-[#1c1c1e]" />
                  </span>
                </div>
              </div>
            )}

            <iframe
              key={preset.id}
              src={iframeSrc}
              title={`KeroSign ${preset.label} Preview`}
              allow="camera; microphone"
              className="w-full flex-1 border-0 bg-[#F2F7EA]"
              style={{ width: preset.width, height: preset.height }}
            />

            {preset.isPhone && (
              <div className="flex h-[18px] shrink-0 items-center justify-center bg-[#FFFDF8]">
                <div className="h-[5px] w-32 rounded-full bg-[#1c1c1e]/80" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
