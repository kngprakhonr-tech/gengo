import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  CameraOff,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { SIGN_ENTRIES } from '../data/signData';
import { DetectedToken, SignEntry, SignSystem } from '../types/sign';
import { FrogSticker } from './FrogSticker';

interface DuoCameraViewProps {
  signSystem: SignSystem;
  tokens: DetectedToken[];
  focusedSignId: string;
  onSelectToken?: (signId: string) => void;
  onSimulateDetect: (signId: string) => void;
  onToggleSignSystem?: () => void;
  onUndo: () => void;
  onClear: () => void;
  onOpenInDictionary: (signId: string) => void;
}

type ZoomPreset = 0.5 | 1 | 2;

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  zoom?: { min: number; max: number; step?: number };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  zoom?: number;
}

export const DuoCameraView: React.FC<DuoCameraViewProps> = ({
  signSystem,
  tokens,
  focusedSignId,
  onSimulateDetect,
  onToggleSignSystem,
  onUndo,
  onClear,
  onOpenInDictionary,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef<boolean>(true);

  const [cameraOn, setCameraOn] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [zoomLevel, setZoomLevel] = useState<ZoomPreset>(0.5);
  const [hwWideActive, setHwWideActive] = useState(false);
  const [hwZoomApplied, setHwZoomApplied] = useState<number | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [typedText, setTypedText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const isEn = signSystem === 'isl';

  const signMap = useMemo(() => {
    const m = new Map<string, SignEntry>();
    SIGN_ENTRIES.forEach((s) => m.set(s.id, s));
    return m;
  }, []);

  const sentence = useMemo(() => {
    if (tokens.length === 0) return '';
    return tokens
      .map((t) =>
        signSystem === 'thsl'
          ? signMap.get(t.signId)?.wordTh.split(' / ')[0] ?? t.signId
          : signMap.get(t.signId)?.wordEn.split(' / ')[0] ?? t.signId
      )
      .join(' ');
  }, [tokens, signMap, signSystem]);

  // Smooth typewriter effect whenever translated text grows
  useEffect(() => {
    if (!sentence) {
      setTypedText('');
      setIsTyping(false);
      return;
    }

    if (!sentence.startsWith(typedText)) {
      if (sentence.length < typedText.length) {
        setTypedText(sentence);
        setIsTyping(false);
        return;
      }
      setTypedText('');
    }

    if (typedText === sentence) {
      setIsTyping(false);
      return;
    }

    setIsTyping(true);
    const timer = window.setTimeout(() => {
      setTypedText(sentence.slice(0, typedText.length + 1));
    }, 36);

    return () => window.clearTimeout(timer);
  }, [sentence, typedText]);

  const applyTrackZoom = async (
    stream: MediaStream,
    targetZoom: ZoomPreset
  ): Promise<{ appliedZoom: number | null; supportsWide: boolean }> => {
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') {
      return { appliedZoom: null, supportsWide: false };
    }
    try {
      const caps = track.getCapabilities() as ExtendedMediaTrackCapabilities;
      if (!caps.zoom) {
        return { appliedZoom: null, supportsWide: false };
      }
      const clamped = Math.min(caps.zoom.max, Math.max(caps.zoom.min, targetZoom));
      await track.applyConstraints({
        advanced: [{ zoom: clamped } as ExtendedMediaTrackConstraintSet],
      });
      return {
        appliedZoom: clamped,
        supportsWide: targetZoom === 0.5 && clamped <= 0.75,
      };
    } catch {
      return { appliedZoom: null, supportsWide: false };
    }
  };

  const findUltraWideDeviceId = async (
    mode: 'user' | 'environment'
  ): Promise<string | null> => {
    if (!navigator.mediaDevices?.enumerateDevices) return null;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      const sideKeywords =
        mode === 'environment' ? /back|rear|environment/i : /front|user|face/i;
      const ultraWideKeywords = /ultra\s*-?\s*wide|0\.5|wide\s*angle/i;

      const exact = videoInputs.find(
        (d) => ultraWideKeywords.test(d.label) && sideKeywords.test(d.label)
      );
      if (exact) return exact.deviceId;

      if (mode === 'environment') {
        const rearUltra = videoInputs.find((d) =>
          /ultra\s*-?\s*wide|0\.5/i.test(d.label)
        );
        if (rearUltra) return rearUltra.deviceId;
      }
      return null;
    } catch {
      return null;
    }
  };

  const startStream = async (
    mode: 'user' | 'environment',
    targetZoom: ZoomPreset = zoomLevel
  ) => {
    setCameraError(null);
    setHwWideActive(false);
    setHwZoomApplied(null);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(isEn ? 'Camera not supported' : 'อุปกรณ์ไม่รองรับกล้อง');
      setCameraOn(false);
      return;
    }

    try {
      let ultraWideId: string | null = null;
      if (targetZoom === 0.5) {
        ultraWideId = await findUltraWideDeviceId(mode);
      }

      const baseVideoConstraints: MediaTrackConstraints = ultraWideId
        ? {
            deviceId: { exact: ultraWideId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: mode,
            width: { ideal: targetZoom === 0.5 ? 1280 : 720 },
            height: { ideal: targetZoom === 0.5 ? 720 : 1280 },
          };

      let stream = await navigator.mediaDevices.getUserMedia({
        video: baseVideoConstraints,
        audio: false,
      });

      let usedUltraWideLens = Boolean(ultraWideId);

      if (targetZoom === 0.5 && !usedUltraWideLens) {
        const discoveredUltraWide = await findUltraWideDeviceId(mode);
        const currentDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
        if (discoveredUltraWide && discoveredUltraWide !== currentDeviceId) {
          try {
            stream.getTracks().forEach((t) => t.stop());
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: discoveredUltraWide },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            });
            usedUltraWideLens = true;
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          }
        }
      }

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const zoomResult = usedUltraWideLens
        ? { appliedZoom: 0.5, supportsWide: true }
        : await applyTrackZoom(stream, targetZoom);

      setHwWideActive(usedUltraWideLens || zoomResult.supportsWide);
      setHwZoomApplied(zoomResult.appliedZoom);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOn(true);
    } catch {
      setCameraError(isEn ? 'Camera permission denied' : 'ไม่ได้เปิดสิทธิ์กล้อง');
      setCameraOn(false);
    }
  };

  const toggleCamera = () => {
    if (cameraOn) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraOn(false);
      return;
    }
    startStream(facingMode, zoomLevel);
  };

  const flipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraOn) {
      startStream(next, zoomLevel);
    }
  };

  const handleSelectZoom = async (nextZoom: ZoomPreset) => {
    if (nextZoom === zoomLevel) return;
    setZoomLevel(nextZoom);

    if (!cameraOn || !streamRef.current) return;

    if (nextZoom === 0.5 || zoomLevel === 0.5) {
      await startStream(facingMode, nextZoom);
      return;
    }

    const res = await applyTrackZoom(streamRef.current, nextZoom);
    setHwWideActive(res.supportsWide);
    setHwZoomApplied(res.appliedZoom);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakSentence = () => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      !sentence
    ) {
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = signSystem === 'thsl' ? 'th-TH' : 'en-US';
    u.rate = 0.95;
    u.onstart = () => setIsSpeaking(true);
    u.onend = () => setIsSpeaking(false);
    u.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const useWideContainFallback = zoomLevel === 0.5 && !hwWideActive;
  const digitalScale =
    zoomLevel === 2 && (hwZoomApplied === null || hwZoomApplied < 1.6) ? 1.8 : 1;
  const videoTransform = `${facingMode === 'user' ? 'scaleX(-1) ' : ''}scale(${digitalScale})`;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#121611] text-white">
      {/* FULL-SCREEN CAMERA FEED */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ transform: videoTransform }}
        className={`absolute inset-0 h-full w-full transition-transform duration-300 ease-out ${
          useWideContainFallback ? 'bg-black object-contain' : 'object-cover'
        } ${cameraOn ? 'block' : 'hidden'}`}
      />

      {/* Standby Screen when Camera is Off */}
      {!cameraOn && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#1e2a1b] via-[#172016] to-[#0f140e] px-6 pb-48">
          <FrogSticker name="mirror" size={110} className="animate-frog-bounce" />
          <button
            type="button"
            onClick={toggleCamera}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#95C459] px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-[#95C459]/30 transition active:scale-95"
          >
            <Camera className="h-4 w-4" />
            <span>{isEn ? 'Open Sign Camera' : 'เปิดกล้องแปลภาษามือ'}</span>
          </button>
          {cameraError && (
            <span className="mt-3 rounded-full bg-[#F5A7AC]/25 px-3.5 py-1 text-xs font-black text-[#FCE8E7] backdrop-blur-md">
              ⚠️ {cameraError}
            </span>
          )}
        </div>
      )}

      {/* Hand-Sign Framing Guide when Camera is Live */}
      {cameraOn && (
        <div className="pointer-events-none absolute inset-x-7 top-16 bottom-[205px] z-10 flex items-center justify-center">
          <div className="relative h-full w-full rounded-3xl border-2 border-dashed border-white/25" />
        </div>
      )}

      {/* Top & Bottom Scrims */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20 bg-gradient-to-b from-black/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-52 bg-gradient-to-t from-black/80 via-black/45 to-transparent" />

      {/* TOP BAR: Sleek Frosted Language Pill + Flip/Dictionary */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-3.5">
        <button
          type="button"
          onClick={() => onToggleSignSystem?.()}
          aria-label="สลับภาษาไทย/สากล"
          className="inline-flex items-center gap-1 rounded-full bg-black/45 p-1 text-[11px] font-black ring-1 ring-white/15 backdrop-blur-md transition active:scale-95"
        >
          <span
            className={`rounded-full px-2.5 py-1 transition-all ${
              !isEn
                ? 'bg-[#95C459] text-white shadow-sm'
                : 'text-white/65'
            }`}
          >
            ไทย
          </span>
          <span
            className={`rounded-full px-2.5 py-1 transition-all ${
              isEn
                ? 'bg-[#95C459] text-white shadow-sm'
                : 'text-white/65'
            }`}
          >
            🌐 สากล
          </span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={flipCamera}
            aria-label="สลับกล้องหน้า/หลัง"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition active:scale-90"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenInDictionary(focusedSignId)}
            aria-label="พจนานุกรม"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-[#FDE8A6] backdrop-blur-md transition active:scale-90"
          >
            <BookOpen className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* BOTTOM TRANSLATOR PANEL: Compact Zoom Pill + Slim Live Typing Card + Frog Gesture Strip */}
      <div className="relative z-20 mt-auto flex flex-col gap-2 px-3.5 pb-[88px]">
        {/* Floating Zoom Selector (0.5x | 1x | 2x) */}
        <div className="flex justify-center">
          <div
            role="group"
            aria-label="ซูมกล้อง"
            className="inline-flex items-center gap-0.5 rounded-full bg-black/55 p-0.5 backdrop-blur-md"
          >
            {([0.5, 1, 2] as ZoomPreset[]).map((z) => {
              const active = zoomLevel === z;
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => handleSelectZoom(z)}
                  className={`flex h-6 min-w-[32px] items-center justify-center rounded-full px-2 text-[10px] font-black transition-all active:scale-90 ${
                    active
                      ? 'bg-[#FDE8A6] text-[#1a2216] shadow'
                      : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  {z === 0.5 ? '.5x' : `${z}x`}
                </button>
              );
            })}
          </div>
        </div>

        {/* COMPACT LIVE TRANSLATED TEXT BAR */}
        <div className="rounded-2xl border border-white/15 bg-[#141a13]/80 p-2.5 shadow-xl backdrop-blur-xl">
          <div className="px-1.5 pb-2">
            {typedText ? (
              <p className="line-clamp-2 text-[15px] font-black leading-snug text-white">
                {typedText}
                <span
                  className={`ml-0.5 inline-block h-4 w-0.5 align-middle bg-[#95C459] ${
                    isTyping ? 'opacity-100' : 'animate-pulse'
                  }`}
                />
              </p>
            ) : (
              <p className="truncate text-xs font-bold text-white/50">
                {isEn
                  ? 'Demo mode — tap a sign below to type & play voice...'
                  : 'โหมดจำลอง — แตะคำด้านล่างเพื่อพิมพ์และกดเล่นเสียง...'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleCamera}
              aria-label={cameraOn ? 'ปิดกล้อง' : 'เปิดกล้อง'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition active:scale-90 ${
                cameraOn
                  ? 'bg-[#F5A7AC]/25 text-[#F5A7AC]'
                  : 'bg-white/15 text-white'
              }`}
            >
              {cameraOn ? (
                <CameraOff className="h-4 w-4" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={speakSentence}
              disabled={!sentence}
              className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-black shadow-sm transition active:scale-95 disabled:opacity-40 ${
                isSpeaking
                  ? 'bg-[#F5A7AC] text-[#4a161b]'
                  : 'bg-[#95C459] text-white'
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{isEn ? 'Stop' : 'หยุดเสียง'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  <span>{isEn ? 'Play Voice' : 'เล่นเสียง'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={tokens.length === 0}
              aria-label="ลบคำล่าสุด"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white transition active:scale-90 disabled:opacity-35"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setIsSpeaking(false);
                onClear();
              }}
              disabled={tokens.length === 0}
              aria-label="ล้างข้อความ"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-[#F5A7AC] transition active:scale-90 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Slim Quick-Gesture Demo Strip with Frog Stickers */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {SIGN_ENTRIES.slice(0, 10).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSimulateDetect(s.id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/50 py-0.5 pr-2 pl-1 text-[10px] font-black text-white backdrop-blur-md transition active:scale-90"
            >
              <FrogSticker name={s.sticker} size={18} alt={s.wordTh} />
              <span>
                {signSystem === 'thsl'
                  ? s.wordTh.split(' / ')[0]
                  : s.wordEn.split(' / ')[0]}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
