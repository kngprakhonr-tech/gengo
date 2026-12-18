import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'live'
  | 'denied'
  | 'missing'
  | 'busy'
  | 'unsupported';

export type CameraFacingMode = 'user' | 'environment';

export interface CameraCapabilitiesInfo {
  zoomRange: { min: number; max: number; step?: number } | null;
  supportedPresets: number[];
}

interface ExtendedCapabilities extends MediaTrackCapabilities {
  zoom?: { min: number; max: number; step?: number };
}

interface ExtendedConstraints extends MediaTrackConstraintSet {
  zoom?: number;
}

export interface CameraStateSnapshot {
  status: CameraStatus;
  facingMode: CameraFacingMode;
  mirrorPreview: boolean;
  supportedZoomPresets: number[];
  activeZoom: number | null;
}

export function mapCameraError(err: unknown): CameraStatus {
  if (!err || typeof err !== 'object') return 'denied';
  const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'denied';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'missing';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'busy';
  }
  return 'denied';
}

export function extractSupportedZoomPresets(
  track: MediaStreamTrack | undefined | null
): CameraCapabilitiesInfo {
  if (!track || typeof track.getCapabilities !== 'function') {
    return { zoomRange: null, supportedPresets: [] };
  }
  try {
    const caps = track.getCapabilities() as ExtendedCapabilities;
    if (
      !caps.zoom ||
      typeof caps.zoom.min !== 'number' ||
      typeof caps.zoom.max !== 'number' ||
      caps.zoom.max <= caps.zoom.min
    ) {
      return { zoomRange: null, supportedPresets: [] };
    }
    const candidates = [0.5, 1, 2];
    const supportedPresets = candidates.filter(
      (z) => z >= caps.zoom!.min && z <= caps.zoom!.max
    );
    return {
      zoomRange: caps.zoom,
      supportedPresets,
    };
  } catch {
    return { zoomRange: null, supportedPresets: [] };
  }
}

export function stopAllMediaTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore stop errors
      }
    });
  } catch {
    // ignore
  }
}

export interface CameraMediaDevicesLike {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
}

/**
 * Pure, testable controller coordinating async getUserMedia requests,
 * stale/late-grant cancellation, track-ended cleanup, and mirror state.
 */
export class CameraStreamController {
  private requestCounter = 0;
  private activeStream: MediaStream | null = null;
  private trackCleanup: (() => void) | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private state: CameraStateSnapshot = {
    status: 'idle',
    facingMode: 'user',
    mirrorPreview: true,
    supportedZoomPresets: [],
    activeZoom: null,
  };
  private readonly getMediaDevices: () => CameraMediaDevicesLike | undefined;
  private readonly onStateChange: (next: CameraStateSnapshot) => void;

  constructor(opts: {
    getMediaDevices?: () => CameraMediaDevicesLike | undefined;
    onStateChange: (next: CameraStateSnapshot) => void;
  }) {
    this.getMediaDevices =
      opts.getMediaDevices ??
      (() => (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined));
    this.onStateChange = opts.onStateChange;
  }

  getSnapshot(): CameraStateSnapshot {
    return { ...this.state };
  }

  attachVideoElement(el: HTMLVideoElement | null): void {
    this.videoEl = el;
    if (el && this.activeStream && this.state.status === 'live') {
      el.srcObject = this.activeStream;
      el.play?.().catch(() => {});
    } else if (el && !this.activeStream) {
      el.srcObject = null;
    }
  }

  private emit(partial: Partial<CameraStateSnapshot>): void {
    this.state = { ...this.state, ...partial };
    this.onStateChange({ ...this.state });
  }

  private teardownStream(): void {
    if (this.trackCleanup) {
      this.trackCleanup();
      this.trackCleanup = null;
    }
    if (this.activeStream) {
      stopAllMediaTracks(this.activeStream);
      this.activeStream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  async start(facing: CameraFacingMode = this.state.facingMode): Promise<void> {
    const reqId = ++this.requestCounter;
    this.teardownStream();

    const devices = this.getMediaDevices();
    if (!devices || typeof devices.getUserMedia !== 'function') {
      this.emit({
        status: 'unsupported',
        facingMode: facing,
        mirrorPreview: facing === 'user',
        supportedZoomPresets: [],
        activeZoom: null,
      });
      return;
    }

    this.emit({
      status: 'requesting',
      facingMode: facing,
      mirrorPreview: facing === 'user',
      supportedZoomPresets: [],
      activeZoom: null,
    });

    try {
      const stream = await devices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      // Late permission grant after cancel/exit/visibility hide: stop immediately!
      if (reqId !== this.requestCounter) {
        stopAllMediaTracks(stream);
        return;
      }

      this.activeStream = stream;
      const track = stream.getVideoTracks()[0];
      const capInfo = extractSupportedZoomPresets(track);

      if (track && typeof track.addEventListener === 'function') {
        const handleEnded = () => {
          if (reqId !== this.requestCounter) return;
          this.stop();
        };
        track.addEventListener('ended', handleEnded);
        this.trackCleanup = () => {
          track.removeEventListener('ended', handleEnded);
        };
      }

      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play?.().catch(() => {});
      }

      if (reqId !== this.requestCounter) {
        this.teardownStream();
        return;
      }

      this.emit({
        status: 'live',
        facingMode: facing,
        mirrorPreview: facing === 'user',
        supportedZoomPresets: capInfo.supportedPresets,
        activeZoom: capInfo.supportedPresets.includes(1)
          ? 1
          : capInfo.supportedPresets[0] ?? null,
      });
    } catch (err) {
      if (reqId !== this.requestCounter) {
        return;
      }
      this.emit({
        status: mapCameraError(err),
        supportedZoomPresets: [],
        activeZoom: null,
      });
    }
  }

  cancelRequest(): void {
    this.requestCounter += 1;
    this.teardownStream();
    this.emit({
      status: 'idle',
      supportedZoomPresets: [],
      activeZoom: null,
    });
  }

  stop(): void {
    this.requestCounter += 1;
    this.teardownStream();
    this.emit({
      status: 'idle',
      supportedZoomPresets: [],
      activeZoom: null,
    });
  }

  async flip(): Promise<void> {
    const nextFacing: CameraFacingMode =
      this.state.facingMode === 'user' ? 'environment' : 'user';
    if (this.state.status === 'live' || this.state.status === 'requesting') {
      await this.start(nextFacing);
    } else {
      this.emit({
        facingMode: nextFacing,
        mirrorPreview: nextFacing === 'user',
      });
    }
  }

  toggleMirror(): void {
    this.emit({ mirrorPreview: !this.state.mirrorPreview });
  }

  async setZoom(preset: number): Promise<void> {
    if (!this.activeStream || this.state.status !== 'live') return;
    if (!this.state.supportedZoomPresets.includes(preset)) return;
    const track = this.activeStream.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: preset } as ExtendedConstraints],
      });
      this.emit({ activeZoom: preset });
    } catch {
      // ignore unsupported constraint error
    }
  }

  dispose(): void {
    this.stop();
    this.videoEl = null;
  }
}

export function useCameraStream(active: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [snapshot, setSnapshot] = useState<CameraStateSnapshot>({
    status: 'idle',
    facingMode: 'user',
    mirrorPreview: true,
    supportedZoomPresets: [],
    activeZoom: null,
  });

  const controllerRef = useRef<CameraStreamController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new CameraStreamController({
      onStateChange: (next) => setSnapshot(next),
    });
  }

  const setVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    controllerRef.current?.attachVideoElement(el);
  }, []);

  useEffect(() => {
    if (!active) {
      controllerRef.current?.stop();
    }
  }, [active]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        controllerRef.current?.stop();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      controllerRef.current?.dispose();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const startCamera = useCallback(() => {
    return controllerRef.current?.start();
  }, []);

  const cancelCameraRequest = useCallback(() => {
    controllerRef.current?.cancelRequest();
  }, []);

  const stopCamera = useCallback(() => {
    controllerRef.current?.stop();
  }, []);

  const flipCamera = useCallback(() => {
    return controllerRef.current?.flip();
  }, []);

  const toggleMirror = useCallback(() => {
    controllerRef.current?.toggleMirror();
  }, []);

  const setCameraZoom = useCallback((preset: number) => {
    return controllerRef.current?.setZoom(preset);
  }, []);

  return {
    videoRef: setVideoRef,
    status: snapshot.status,
    facingMode: snapshot.facingMode,
    mirrorPreview: snapshot.mirrorPreview,
    supportedZoomPresets: snapshot.supportedZoomPresets,
    activeZoom: snapshot.activeZoom,
    startCamera,
    cancelCameraRequest,
    stopCamera,
    flipCamera,
    toggleMirror,
    setCameraZoom,
  };
}
