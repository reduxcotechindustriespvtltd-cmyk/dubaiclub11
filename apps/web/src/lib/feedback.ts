'use client';

/**
 * Sound and haptics.
 *
 * Tones are synthesised with WebAudio rather than shipped as files: nothing to download
 * on a phone connection, nothing to licence, and nothing to add to the APK. The context
 * is created on the first gesture, because a browser will not let it start before one.
 *
 * Everything here is decoration. A muted or unsupported device loses no information:
 * every outcome is also stated in text on the screen.
 */

type Cue = 'tap' | 'bet' | 'win' | 'bigWin' | 'lose' | 'reveal' | 'crash';

const STORAGE_KEY = 'gz-sound';

let context: AudioContext | null = null;
let muted = false;

if (typeof window !== 'undefined') {
  try {
    muted = localStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    // Storage disabled: sound stays on for the session.
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(next: boolean): void {
  muted = next;
  try {
    localStorage.setItem(STORAGE_KEY, next ? 'off' : 'on');
  } catch {
    // Nothing to persist to; the setting lasts the session.
  }
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  context ??= new Ctor();
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** One note. `at` is an offset in seconds from now, so a cue can be a short phrase. */
function note(
  frequency: number,
  { at = 0, length = 0.12, gain = 0.07, type = 'sine' as OscillatorType } = {},
): void {
  const ctx = audio();
  if (!ctx) return;

  const start = ctx.currentTime + at;
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);

  // A hard start or stop on a gain node clicks; ramp both ends.
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);

  oscillator.connect(envelope).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

/** A short burst of filtered noise, for a crash. */
function noise(length = 0.3, gain = 0.06): void {
  const ctx = audio();
  if (!ctx) return;

  const frames = Math.floor(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    // Decaying white noise.
    channel[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
  }

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const envelope = ctx.createGain();

  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  envelope.gain.value = gain;

  source.connect(filter).connect(envelope).connect(ctx.destination);
  source.start();
}

const PATTERNS: Record<Cue, number[]> = {
  tap: [8],
  bet: [12],
  win: [14, 40, 14],
  bigWin: [18, 40, 18, 40, 30],
  lose: [26],
  reveal: [6],
  crash: [40, 60, 40],
};

export function play(cue: Cue): void {
  if (typeof window !== 'undefined' && navigator.vibrate) {
    // Haptics are independent of the mute switch on purpose: a phone on silent still
    // expects to buzz, and the OS switch already governs that.
    try {
      navigator.vibrate(PATTERNS[cue]);
    } catch {
      // Unsupported or blocked; nothing is lost.
    }
  }

  if (muted) return;

  switch (cue) {
    case 'tap':
      note(520, { length: 0.05, gain: 0.04, type: 'triangle' });
      break;
    case 'bet':
      note(392, { length: 0.07, gain: 0.05, type: 'triangle' });
      note(523.25, { at: 0.06, length: 0.09, gain: 0.05, type: 'triangle' });
      break;
    case 'reveal':
      note(880, { length: 0.05, gain: 0.035, type: 'sine' });
      break;
    case 'win':
      note(523.25, { length: 0.12 });
      note(659.25, { at: 0.09, length: 0.12 });
      note(783.99, { at: 0.18, length: 0.2 });
      break;
    case 'bigWin':
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
        note(frequency, { at: index * 0.08, length: 0.22, gain: 0.08 });
      });
      break;
    case 'lose':
      note(196, { length: 0.16, gain: 0.05, type: 'triangle' });
      note(146.83, { at: 0.12, length: 0.22, gain: 0.05, type: 'triangle' });
      break;
    case 'crash':
      noise();
      note(110, { length: 0.3, gain: 0.05, type: 'sawtooth' });
      break;
  }
}

/**
 * The wheel: a run of ticks that crowd together at the start and spread out as it
 * settles, which is what a real wheel sounds like slowing down. Scheduled in one go
 * rather than driven by a timer, so the rhythm does not stutter when the main thread is
 * busy drawing the spin.
 */
export function playSpin(durationMs = 4_000): void {
  if (typeof window !== 'undefined' && navigator.vibrate) {
    try {
      navigator.vibrate([10, 60, 10, 90, 10, 130, 10, 200, 14]);
    } catch {
      // Unsupported or blocked; nothing is lost.
    }
  }

  if (muted) return;
  const ctx = audio();
  if (!ctx) return;

  const seconds = durationMs / 1000;
  const ticks = 38;
  for (let index = 0; index < ticks; index += 1) {
    // Ease out: the gaps grow as the wheel loses speed.
    const progress = index / ticks;
    const at = (1 - (1 - progress) ** 2.4) * seconds;
    note(1_400 - progress * 450, {
      at,
      length: 0.035,
      gain: 0.03 * (1 - progress * 0.55),
      type: 'square',
    });
  }
}
