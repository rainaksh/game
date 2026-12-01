import {useEffect, useState} from 'react';

export interface SoundSettings {
  enabled: boolean;
  volume: number; // 0.0 to 1.0
}

const STORAGE_KEY = 'rainaksh_sound_prefs_v1';

function loadInitialSettings(): SoundSettings {
  if (typeof window === 'undefined') {
    return {enabled: true, volume: 0.65};
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {enabled: true, volume: 0.65};
    const parsed = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume:
        typeof parsed.volume === 'number' &&
        Number.isFinite(parsed.volume) &&
        parsed.volume >= 0 &&
        parsed.volume <= 1
          ? parsed.volume
          : 0.65,
    };
  } catch {
    return {enabled: true, volume: 0.65};
  }
}

class SoundManagementService {
  private settings: SoundSettings = loadInitialSettings();
  private listeners = new Set<(next: SoundSettings) => void>();

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private lastClickAt = 0;
  private lastSemanticAt = 0;
  private globalListenerInstalled = false;

  getSettings(): SoundSettings {
    return {...this.settings};
  }

  subscribe(listener: (next: SoundSettings) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persistAndNotify() {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // ignore storage restrictions
    }
    const snapshot = this.getSettings();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  setEnabled(enabled: boolean) {
    this.settings = {...this.settings, enabled};
    if (this.masterGain && this.ctx) {
      const target = enabled ? this.settings.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
    this.persistAndNotify();
    if (enabled) {
      this.playNav();
    }
  }

  toggleEnabled(): boolean {
    const next = !this.settings.enabled;
    this.setEnabled(next);
    return next;
  }

  setVolume(volume: number) {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
    this.settings = {
      ...this.settings,
      volume: clamped,
      enabled: clamped > 0 ? true : this.settings.enabled,
    };
    if (this.masterGain && this.ctx) {
      const target = this.settings.enabled ? clamped : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
    this.persistAndNotify();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.settings.enabled || this.settings.volume <= 0.005) {
      return null;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext})
          .webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.settings.enabled ? this.settings.volume : 0,
          this.ctx.currentTime
        );

        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.06);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }
    return buffer;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.compressor || ctx.destination;
  }

  /**
   * Subtle tactile UI button click — short filtered micro-tap + soft sine transient.
   */
  playClick() {
    const nowMs = performance.now();
    if (nowMs - this.lastClickAt < 42) return;
    this.lastClickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Soft crystalline sine transient
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, t);
    osc.frequency.exponentialRampToValueAtTime(430, t + 0.028);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.065, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.036);

    // 2. Micro air-tap texture
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, t);
      filter.Q.setValueAtTime(2.2, t);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.022, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      noise.start(t);
      noise.stop(t + 0.02);
    }
  }

  /**
   * Even lighter navigation / tab tick.
   */
  playNav() {
    const nowMs = performance.now();
    if (nowMs - this.lastClickAt < 42) return;
    this.lastClickAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.022);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  /**
   * Gentle rising harmonic cue when a modal or special window opens.
   */
  playPopupOpen() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes = [523.25, 783.99]; // C5 -> G5

    notes.forEach((freq, idx) => {
      const start = t + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /**
   * Subtle falling cue when closing a modal.
   */
  playPopupClose() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.075);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.04, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /**
   * Warm major-9th crystalline chime for successful auth, saves, purchases, and actions.
   */
  playSuccess() {
    const nowMs = performance.now();
    if (nowMs - this.lastSemanticAt < 90) return;
    this.lastSemanticAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // C5 -> E5 -> G5 -> D6 silky bloom
    const notes = [
      {freq: 523.25, delay: 0, peak: 0.065, dur: 0.22},
      {freq: 659.25, delay: 0.055, peak: 0.06, dur: 0.24},
      {freq: 783.99, delay: 0.11, peak: 0.055, dur: 0.28},
      {freq: 1174.66, delay: 0.165, peak: 0.042, dur: 0.34},
    ];

    notes.forEach(({freq, delay, peak, dur}) => {
      const start = t + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * Celebratory sparkling arpeggio for Daily Rewards, Coins, Gifts, and Game Wins.
   */
  playReward() {
    const nowMs = performance.now();
    if (nowMs - this.lastSemanticAt < 90) return;
    this.lastSemanticAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // G5 -> B5 -> D6 -> G6 shimmering arpeggio
    const notes = [
      {freq: 783.99, delay: 0, peak: 0.06, dur: 0.18},
      {freq: 987.77, delay: 0.05, peak: 0.06, dur: 0.2},
      {freq: 1174.66, delay: 0.1, peak: 0.065, dur: 0.24},
      {freq: 1567.98, delay: 0.155, peak: 0.055, dur: 0.38},
    ];

    notes.forEach(({freq, delay, peak, dur}) => {
      const start = t + delay;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, start);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.18, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(out);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + dur + 0.02);
      overtone.stop(start + dur + 0.02);
    });
  }

  /**
   * Polite, muted low tactile error cue — clear feedback without harsh buzzer sound.
   */
  playError() {
    const nowMs = performance.now();
    if (nowMs - this.lastSemanticAt < 90) return;
    this.lastSemanticAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const pulses = [
      {freq: 225, delay: 0, dur: 0.085},
      {freq: 175, delay: 0.08, dur: 0.13},
    ];

    pulses.forEach(({freq, delay, dur}) => {
      const start = t + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, start + dur);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.08, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * TypingClub tactile keystroke tones synced with global sound engine.
   */
  playKeyTone(type: 'hit' | 'miss' | 'finish', localEnabled = true) {
    if (!localEnabled) return;
    if (type === 'finish') {
      this.playReward();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'hit') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.exponentialRampToValueAtTime(510, t + 0.032);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.048);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  /**
   * Installs a global delegated listener so every interactive control across the platform
   * automatically gets a subtle tactile UI click without duplicating handlers.
   */
  installGlobalClickSoundListener(): () => void {
    if (typeof document === 'undefined' || this.globalListenerInstalled) {
      return () => {};
    }
    this.globalListenerInstalled = true;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactive = target.closest(
        'button, a[href], [role="button"], select, input[type="checkbox"], input[type="radio"]'
      ) as HTMLElement | null;
      if (!interactive) return;

      if (
        interactive.hasAttribute('disabled') ||
        interactive.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }

      const cue = interactive.getAttribute('data-sound');
      if (cue === 'none') return;
      if (cue === 'nav' || interactive.closest('nav')) {
        this.playNav();
        return;
      }
      this.playClick();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a[href], [role="button"]'
      ) as HTMLElement | null;
      if (!interactive || interactive.hasAttribute('disabled')) return;
      const cue = interactive.getAttribute('data-sound');
      if (cue === 'none') return;
      if (cue === 'nav' || interactive.closest('nav')) {
        this.playNav();
        return;
      }
      this.playClick();
    };

    document.addEventListener('pointerdown', handlePointerDown, {
      capture: true,
      passive: true,
    });
    document.addEventListener('keydown', handleKeyDown, {
      capture: true,
      passive: true,
    });

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, {
        capture: true,
      });
      document.removeEventListener('keydown', handleKeyDown, {
        capture: true,
      });
      this.globalListenerInstalled = false;
    };
  }
}

export const soundService = new SoundManagementService();

export function useSoundSettings(): SoundSettings {
  const [settings, setSettings] = useState<SoundSettings>(() =>
    soundService.getSettings()
  );

  useEffect(() => {
    return soundService.subscribe(setSettings);
  }, []);

  return settings;
}
