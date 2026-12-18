import { describe, expect, it, vi } from 'vitest';
import { CameraStreamController, mapCameraError } from '../hooks/useCameraStream';

function makeFakeTrack(zoomCaps?: { min: number; max: number; step?: number }) {
  const listeners = new Map<string, Set<() => void>>();
  return {
    stop: vi.fn(),
    getCapabilities: () => (zoomCaps ? { zoom: zoomCaps } : {}),
    applyConstraints: vi.fn().mockResolvedValue(undefined),
    addEventListener: (ev: string, fn: () => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev: string, fn: () => void) => {
      listeners.get(ev)?.delete(fn);
    },
    emitEnded: () => {
      listeners.get('ended')?.forEach((fn) => fn());
    },
  };
}

describe('cameraLifecycle', () => {
  it('stops all tracks immediately if permission resolves after exit/cancel', async () => {
    const fakeTrack = makeFakeTrack({ min: 1, max: 2, step: 0.1 });
    const fakeStream = { getTracks: () => [fakeTrack], getVideoTracks: () => [fakeTrack] } as unknown as MediaStream;

    let resolveMedia!: (s: MediaStream) => void;
    const getUserMedia = vi.fn(
      () =>
        new Promise<MediaStream>((res) => {
          resolveMedia = res;
        })
    );

    let latestStatus = 'idle';
    const controller = new CameraStreamController({
      getMediaDevices: () => ({ getUserMedia }),
      onStateChange: (s) => {
        latestStatus = s.status;
      },
    });

    const startPromise = controller.start('user');
    expect(latestStatus).toBe('requesting');

    // User cancels or exits before getUserMedia resolves
    controller.cancelRequest();
    expect(latestStatus).toBe('idle');

    // Permission granted late
    resolveMedia(fakeStream);
    await startPromise;

    expect(fakeTrack.stop).toHaveBeenCalledTimes(1);
    expect(latestStatus).toBe('idle');
  });

  it('clears srcObject, stops tracks on stop, and exposes only supported zoom presets', async () => {
    const fakeTrack = makeFakeTrack({ min: 1, max: 2 });
    const fakeStream = { getTracks: () => [fakeTrack], getVideoTracks: () => [fakeTrack] } as unknown as MediaStream;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const videoEl = {
      srcObject: null as MediaStream | null,
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;

    let snapshot = {
      status: 'idle',
      supportedZoomPresets: [] as number[],
      mirrorPreview: true,
    };

    const controller = new CameraStreamController({
      getMediaDevices: () => ({
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      }),
      onStateChange: (s) => {
        snapshot = s;
      },
    });

    controller.attachVideoElement(videoEl);
    await controller.start('user');

    expect(snapshot.status).toBe('live');
    expect(snapshot.mirrorPreview).toBe(true);
    expect(snapshot.supportedZoomPresets).toEqual([1, 2]);
    expect(videoEl.srcObject).toBe(fakeStream);
    expect(fetchSpy).not.toHaveBeenCalled();

    controller.stop();
    expect(fakeTrack.stop).toHaveBeenCalledTimes(1);
    expect(videoEl.srcObject).toBeNull();
    expect(snapshot.status).toBe('idle');

    vi.unstubAllGlobals();
  });

  it('maps hardware/permission errors distinctly without retrying automatically', async () => {
    expect(mapCameraError({ name: 'NotAllowedError' })).toBe('denied');
    expect(mapCameraError({ name: 'NotFoundError' })).toBe('missing');
    expect(mapCameraError({ name: 'NotReadableError' })).toBe('busy');

    const getUserMedia = vi.fn().mockRejectedValue({ name: 'NotAllowedError' });
    let status = 'idle';
    const controller = new CameraStreamController({
      getMediaDevices: () => ({ getUserMedia }),
      onStateChange: (s) => {
        status = s.status;
      },
    });

    await controller.start('user');
    expect(status).toBe('denied');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });
});
