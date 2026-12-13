import { useCallback, useEffect, useState } from 'react';

const AUDIO_STORAGE_KEY = 'kta_v2_audio_prefs';

export type AudioSettings = {
  muted: boolean;
  volume: number; // 0..1
};

type Listener = (settings: AudioSettings) => void;

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.7;
  return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
}

export class SynthesizedSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private settings: AudioSettings = { muted: false, volume: 0.7 };
  private listeners = new Set<Listener>();

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs() {
    const storage = safeGetStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      this.settings = {
        muted: Boolean(parsed.muted),
        volume: clampVolume(parsed.volume ?? 0.7),
      };
    } catch {
      // ignore corrupt storage
    }
  }

  private savePrefs() {
    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
      } catch {
        // ignore
      }
    }
    this.syncMasterGain();
    this.listeners.forEach((cb) => cb({ ...this.settings }));
  }

  private syncMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const gainVal = this.settings.muted ? 0 : this.settings.volume;
    this.masterGain.gain.setTargetAtTime(gainVal, this.ctx.currentTime, 0.01);
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  isMuted(): boolean {
    return this.settings.muted;
  }

  getVolume(): number {
    return this.settings.volume;
  }

  setMuted(muted: boolean) {
    this.settings = { ...this.settings, muted };
    this.savePrefs();
  }

  toggleMute() {
    this.setMuted(!this.settings.muted);
  }

  setVolume(volume: number) {
    const clamped = clampVolume(volume);
    this.settings = {
      muted: clamped === 0 ? true : false,
      volume: clamped,
    };
    this.savePrefs();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getOutput(): { ctx: AudioContext; out: GainNode } | null {
    if (this.settings.muted || this.settings.volume <= 0) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.volume;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain) return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  /** Crisp, tactile mechanical key click */
  playKeyClick(combo = 0) {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = 540 + Math.min(combo, 20) * 14;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.22, now + 0.028);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Soft, non-harsh error thud */
  playErrorThud() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(108, now + 0.1);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Warm resonant lotus-hop / cluster chime */
  playLotusHopChime() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [659.25, 880.0]; // E5 -> A5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.042;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  /** Ascending combo power-up sparkle for 5x / 10x / 20x milestones */
  playComboPowerUp(combo: number) {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes =
      combo >= 10
        ? [587.33, 739.99, 880.0, 1174.66] // D5 F#5 A5 D6
        : [523.25, 659.25, 783.99]; // C5 E5 G5

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.045;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.095, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  /** Metallic sword slash + bright critical hit ring */
  playSwordSlash(critTier: 0 | 1 | 2 = 0) {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    const startFreq = critTier === 2 ? 1260 : critTier === 1 ? 990 : 760;
    sweep.frequency.setValueAtTime(startFreq, now);
    sweep.frequency.exponentialRampToValueAtTime(210, now + 0.13);

    sweepGain.gain.setValueAtTime(0.085, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    sweep.connect(sweepGain);
    sweepGain.connect(out);
    sweep.start(now);
    sweep.stop(now + 0.15);

    if (critTier > 0) {
      const ring = ctx.createOscillator();
      const ringGain = ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(critTier === 2 ? 1318.5 : 1046.5, now + 0.03);
      ringGain.gain.setValueAtTime(0.1, now + 0.03);
      ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      ring.connect(ringGain);
      ringGain.connect(out);
      ring.start(now + 0.03);
      ring.stop(now + 0.25);
    }
  }

  /** Heavy bass Boss strike impact */
  playBossStrike() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  /** Stage clear celebratory arpeggio */
  playStageClear() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /** Triumphant World Boss victory fanfare */
  playVictoryFanfare() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, t: 0, dur: 0.14 },
      { freq: 659.25, t: 0.11, dur: 0.14 },
      { freq: 783.99, t: 0.22, dur: 0.14 },
      { freq: 880.0, t: 0.33, dur: 0.14 },
      { freq: 783.99, t: 0.44, dur: 0.12 },
      { freq: 1046.5, t: 0.56, dur: 0.42 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + n.t;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + n.dur + 0.02);
    }
  }

  /** Gentle encouraging defeat chime */
  playDefeatChime() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [392.0, 349.23, 329.63];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.095, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  // Backward-compatible aliases
  playKeyTick = (combo = 0) => this.playKeyClick(combo);
  playClusterComplete = () => this.playLotusHopChime();
  playMistakeThud = () => this.playErrorThud();
  playBossVictoryFanfare = () => this.playVictoryFanfare();
}

export const soundEngine = new SynthesizedSoundEngine();

export function useAudioSettings() {
  const [settings, setSettings] = useState<AudioSettings>(() =>
    soundEngine.getSettings(),
  );

  useEffect(() => {
    return soundEngine.subscribe(setSettings);
  }, []);

  const toggleMute = useCallback(() => {
    soundEngine.toggleMute();
  }, []);

  const setVolume = useCallback((v: number) => {
    soundEngine.setVolume(v);
  }, []);

  return {
    muted: settings.muted,
    volume: settings.volume,
    toggleMute,
    setVolume,
  };
}
