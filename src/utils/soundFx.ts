let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(value: boolean) {
  muted = value;
}

export function isSoundMuted(): boolean {
  return muted;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  startOffset = 0,
  volume = 0.12
) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTap() {
  playTone(520, 0.06, 'sine', 0, 0.06);
}

export function playCorrect() {
  playTone(587.33, 0.14, 'triangle', 0, 0.14); // D5
  playTone(880, 0.24, 'triangle', 0.11, 0.15); // A5
}

export function playWrong() {
  playTone(240, 0.16, 'sawtooth', 0, 0.08);
  playTone(190, 0.22, 'sawtooth', 0.13, 0.08);
}

export function playWin() {
  playTone(523.25, 0.12, 'triangle', 0, 0.13); // C5
  playTone(659.25, 0.12, 'triangle', 0.1, 0.13); // E5
  playTone(783.99, 0.14, 'triangle', 0.2, 0.14); // G5
  playTone(1046.5, 0.32, 'triangle', 0.31, 0.16); // C6
}
