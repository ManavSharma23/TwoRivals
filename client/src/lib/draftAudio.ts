import { sound } from './sound';

class DraftAudioEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (sound.muted || typeof window === 'undefined') return null;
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

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainMax = 0.08,
    delaySec = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainMax, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  coinSpin() {
    this.playTone(420, 840, 0.14, 'triangle', 0.06, 0);
    this.playTone(620, 980, 0.14, 'triangle', 0.05, 0.16);
    this.playTone(540, 1080, 0.16, 'triangle', 0.05, 0.32);
  }

  coinLand() {
    this.playTone(987.77, 1318.51, 0.22, 'triangle', 0.09, 0);
    this.playTone(1318.51, 1318.51, 0.18, 'sine', 0.05, 0.08);
  }

  cardDealTick(index = 0) {
    const freq = 340 + index * 32;
    this.playTone(freq, freq * 1.15, 0.04, 'triangle', 0.035, 0);
  }

  hoverSelect() {
    this.playTone(600, 620, 0.025, 'sine', 0.03, 0);
  }

  botScanBlip() {
    this.playTone(420, 430, 0.032, 'sine', 0.032, 0);
  }

  banLock() {
    // Dual-oscillator bass drop (sawtooth 200Hz->40Hz + sine 90Hz->35Hz)
    this.playTone(200, 40, 0.24, 'sawtooth', 0.075, 0);
    this.playTone(90, 35, 0.26, 'sine', 0.11, 0);
  }

  pickLock() {
    // Two-note ascending chime (520Hz -> 780Hz)
    this.playTone(520, 520, 0.09, 'triangle', 0.08, 0);
    this.playTone(780, 780, 0.15, 'triangle', 0.09, 0.08);
  }

  deciderLock() {
    // 4-note ascending victory arpeggio (523 -> 659 -> 784 -> 1047Hz)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(freq, freq, 0.24, 'triangle', 0.075, idx * 0.075);
    });
  }

  countdownTick(urgent = false) {
    if (urgent) {
      this.playTone(900, 900, 0.048, 'square', 0.045, 0);
    } else {
      this.playTone(660, 620, 0.045, 'sine', 0.035, 0);
    }
  }

  letsGoSwell() {
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.28, 'triangle', 0.065, idx * 0.075);
    });
    this.playTone(196, 392, 0.42, 'sine', 0.06, 0.05);
  }

  matchPointPulse() {
    this.playTone(110, 82, 0.26, 'sine', 0.085, 0);
    this.playTone(220, 220, 0.18, 'triangle', 0.045, 0.12);
  }

  seriesWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.26, 'triangle', 0.085, idx * 0.085);
    });
  }

  seriesLoss() {
    const notes = [392.0, 349.23, 293.66];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.96, 0.25, 'sine', 0.07, idx * 0.11);
    });
  }
}

export const draftAudio = new DraftAudioEngine();
