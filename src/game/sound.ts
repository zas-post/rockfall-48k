import { SoundEvent } from './types';

class SpeccyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private adSuspended: boolean = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.adSuspended) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setAdSuspended(suspended: boolean) {
    this.adSuspended = suspended;
    if (!this.ctx) return;
    if (suspended && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!suspended && !this.muted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'square',
    volume: number = 0.08,
    delay: number = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  public play(event: SoundEvent) {
    if (this.muted) return;

    switch (event) {
      case 'step':
        this.playTone(140, 0.035, 'square', 0.035, 0, 90);
        break;
      case 'dig':
        this.playTone(220, 0.045, 'sawtooth', 0.055, 0, 110);
        this.playTone(130, 0.03, 'square', 0.04, 0.015, 70);
        break;
      case 'boulder_land':
        this.playTone(95, 0.08, 'square', 0.09, 0, 42);
        break;
      case 'diamond':
        this.playTone(660, 0.055, 'square', 0.07, 0);
        this.playTone(880, 0.055, 'square', 0.07, 0.05);
        this.playTone(1320, 0.09, 'square', 0.07, 0.1);
        break;
      case 'magic_convert':
        this.playTone(520, 0.06, 'square', 0.06, 0, 1040);
        break;
      case 'exit_open':
        this.playTone(440, 0.08, 'square', 0.09, 0);
        this.playTone(554, 0.08, 'square', 0.09, 0.08);
        this.playTone(659, 0.08, 'square', 0.09, 0.16);
        this.playTone(880, 0.22, 'square', 0.1, 0.24);
        break;
      case 'explosion':
        this.playTone(160, 0.16, 'sawtooth', 0.11, 0, 32);
        this.playTone(110, 0.2, 'square', 0.09, 0.03, 28);
        break;
      case 'tick_low':
        this.playTone(980, 0.04, 'square', 0.05, 0);
        break;
      case 'win':
        [523, 659, 784, 1046, 784, 1046].forEach((freq, idx) => {
          this.playTone(freq, idx === 5 ? 0.28 : 0.09, 'square', 0.085, idx * 0.09);
        });
        break;
      case 'die':
        this.playTone(340, 0.12, 'sawtooth', 0.09, 0, 180);
        this.playTone(180, 0.14, 'square', 0.09, 0.11, 90);
        this.playTone(95, 0.25, 'sawtooth', 0.09, 0.24, 40);
        break;
    }
  }
}

export const speccyAudio = new SpeccyAudioEngine();
