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

  /** Metallic sword slash + bright critical hit ring (3-tier anime RPG skills) */
  playSwordSlash(critTier: 0 | 1 | 2 = 0) {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    const startFreq = critTier === 2 ? 1420 : critTier === 1 ? 1050 : 760;
    sweep.frequency.setValueAtTime(startFreq, now);
    sweep.frequency.exponentialRampToValueAtTime(critTier === 2 ? 160 : 210, now + 0.14);

    sweepGain.gain.setValueAtTime(critTier === 2 ? 0.11 : 0.085, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    sweep.connect(sweepGain);
    sweepGain.connect(out);
    sweep.start(now);
    sweep.stop(now + 0.16);

    if (critTier === 1) {
      // Twin Lotus Cross Slash harmonic ring
      [1046.5, 1318.51].forEach((freq, idx) => {
        const ring = ctx.createOscillator();
        const ringGain = ctx.createGain();
        const start = now + 0.025 + idx * 0.04;
        ring.type = 'triangle';
        ring.frequency.setValueAtTime(freq, start);
        ringGain.gain.setValueAtTime(0.095, start);
        ringGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
        ring.connect(ringGain);
        ringGain.connect(out);
        ring.start(start);
        ring.stop(start + 0.24);
      });
    } else if (critTier === 2) {
      // Naga Lightning Ultimate: low thunder rumble + soaring lightning triad
      const thunder = ctx.createOscillator();
      const thunderGain = ctx.createGain();
      thunder.type = 'sawtooth';
      thunder.frequency.setValueAtTime(140, now + 0.02);
      thunder.frequency.exponentialRampToValueAtTime(48, now + 0.3);
      thunderGain.gain.setValueAtTime(0.14, now + 0.02);
      thunderGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      thunder.connect(thunderGain);
      thunderGain.connect(out);
      thunder.start(now + 0.02);
      thunder.stop(now + 0.34);

      [880, 1318.51, 1760].forEach((freq, idx) => {
        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        const start = now + 0.03 + idx * 0.035;
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(freq, start);
        chimeGain.gain.setValueAtTime(0.095, start);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
        chime.connect(chimeGain);
        chimeGain.connect(out);
        chime.start(start);
        chime.stop(start + 0.3);
      });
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

  /** Playful tuk-tuk double-honk + cartoon spring boing on mistake */
  playTukTukHornBoing() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Two-pulse nasal tuk-tuk horn ("beep-beep!")
    const honkStarts = [0, 0.085];
    for (const offset of honkStarts) {
      const start = now + offset;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const gain = ctx.createGain();

      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.setValueAtTime(440, start);
      oscB.frequency.setValueAtTime(554.37, start);

      gain.gain.setValueAtTime(0.065, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.068);

      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(out);

      oscA.start(start);
      oscB.start(start);
      oscA.stop(start + 0.072);
      oscB.stop(start + 0.072);
    }

    // Springy cartoon boing sweep
    const boingStart = now + 0.14;
    const boing = ctx.createOscillator();
    const boingGain = ctx.createGain();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(185, boingStart);
    boing.frequency.exponentialRampToValueAtTime(345, boingStart + 0.06);
    boing.frequency.exponentialRampToValueAtTime(215, boingStart + 0.13);

    boingGain.gain.setValueAtTime(0.09, boingStart);
    boingGain.gain.exponentialRampToValueAtTime(0.0001, boingStart + 0.14);

    boing.connect(boingGain);
    boingGain.connect(out);
    boing.start(boingStart);
    boing.stop(boingStart + 0.15);
  }

  /** Classic bright two-note Mario-style golden coin chime (B5 -> E6) */
  playMarioCoinChime() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [
      { freq: 987.77, t: 0, dur: 0.075 },
      { freq: 1318.51, t: 0.07, dur: 0.24 },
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
      osc.stop(start + n.dur + 0.015);
    }
  }

  /** Satisfying cartoon enemy stomp + cheerful pop */
  playEnemyStompPop() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Cushioned stomp thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(260, now);
    thump.frequency.exponentialRampToValueAtTime(92, now + 0.06);
    thumpGain.gain.setValueAtTime(0.12, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    thump.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.07);

    // Bright cartoon pop
    const popStart = now + 0.045;
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(320, popStart);
    pop.frequency.exponentialRampToValueAtTime(790, popStart + 0.075);
    popGain.gain.setValueAtTime(0.095, popStart);
    popGain.gain.exponentialRampToValueAtTime(0.0001, popStart + 0.085);
    pop.connect(popGain);
    popGain.connect(out);
    pop.start(popStart);
    pop.stop(popStart + 0.09);
  }

  /** Soft comical hollow cartoon bonk on mistake */
  playCartoonBonk() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.075);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.14);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Crystalline Golden Aegis Shield Parry chime */
  playShieldParry() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [1046.5, 1567.98, 2093.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.028;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.095, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  /** Playful low villain chuckle when boss taunts on mistake */
  playBossTauntChuckle() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const freqs = [165, 145, 130];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.075;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, start + 0.055);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.062);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.068);
    });
  }

  /** Dramatic golden shatter sweep + triumphant major-9th victory fanfare chord */
  playBossShatterVictoryChord() {
    const audio = this.getOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Shimmering shatter swell
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(320, now);
    sweep.frequency.exponentialRampToValueAtTime(1680, now + 0.26);
    sweepGain.gain.setValueAtTime(0.075, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    sweep.connect(sweepGain);
    sweepGain.connect(out);
    sweep.start(now);
    sweep.stop(now + 0.34);

    // Warm triumphant Cmaj9 fanfare chord
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + 0.14 + idx * 0.035;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.68);
      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.72);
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
