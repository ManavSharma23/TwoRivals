import { sound } from './sound';

class SoundEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (sound.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainMax = 0.06,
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

  /** Soft glass pop on incoming chat message */
  chatPop() {
    this.tone(540, 880, 0.075, 'sine', 0.05, 0);
    this.tone(920, 1080, 0.055, 'triangle', 0.03, 0.03);
  }

  /** Light sparkle-blip on floating emote */
  emoteSparkle() {
    this.tone(740, 1180, 0.09, 'triangle', 0.05, 0);
    this.tone(1320, 1568, 0.11, 'sine', 0.04, 0.045);
  }

  /** Subtle warm ping on AtlasBot banter bubble */
  banterPing() {
    this.tone(440, 587.33, 0.09, 'triangle', 0.045, 0);
    this.tone(659.25, 659.25, 0.1, 'sine', 0.03, 0.05);
  }

  /** Clean airy whoosh on screen transitions */
  whoosh() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const duration = 0.22;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + duration);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(ctx.currentTime);
  }

  /** Mechanical click-ding on Series Score odometer flip */
  odometerDing() {
    this.tone(360, 190, 0.04, 'square', 0.035, 0);
    this.tone(880, 1046.5, 0.14, 'triangle', 0.055, 0.025);
  }

  /** Rapid roulette scanner tick */
  rouletteTick() {
    this.tone(620, 680, 0.028, 'sine', 0.035, 0);
  }

  /** Ascending lock-in chime for each of the 7 selected pool cards */
  rouletteLock(index: number) {
    const base = 440 * Math.pow(1.07, index);
    this.tone(base, base * 1.25, 0.11, 'triangle', 0.06, 0);
  }

  /** Tactile spring format card select */
  formatLock() {
    this.tone(480, 720, 0.12, 'triangle', 0.07, 0);
    this.tone(960, 960, 0.14, 'sine', 0.045, 0.06);
  }

  /** Subtle low-clock tick */
  lowClockTick() {
    this.tone(860, 760, 0.04, 'sine', 0.05, 0);
  }

  /** Match Point deep bass swell */
  matchPointSwell() {
    this.tone(98, 73.42, 0.34, 'sine', 0.09, 0);
    this.tone(196, 220, 0.24, 'triangle', 0.04, 0.1);
  }

  /** Rich celebratory arpeggio + sparkle shimmer on Series Victory */
  seriesVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.01, 0.28, 'triangle', 0.075, idx * 0.075);
    });
    this.tone(1567.98, 2093, 0.36, 'sine', 0.04, 0.35);
  }

  seriesDefeat() {
    const notes = [392.0, 349.23, 293.66];
    notes.forEach((n, idx) => {
      this.tone(n, n * 0.96, 0.26, 'sine', 0.065, idx * 0.11);
    });
  }

  /** Soft tabletop card-rustle on fan hover */
  cardRustle() {
    const ctx = this.getCtx();
    if (!ctx) return;
    const dur = 0.055;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.032;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  /** Crisp 3D card flip snap */
  cardFlipSnap() {
    this.tone(420, 960, 0.06, 'triangle', 0.065, 0);
    this.tone(180, 110, 0.045, 'sine', 0.045, 0.02);
  }

  /** Magical chime when equipping a Relic Seal */
  relicAttachChime() {
    this.tone(783.99, 1046.5, 0.14, 'sine', 0.055, 0);
    this.tone(1318.51, 1567.98, 0.18, 'triangle', 0.045, 0.06);
  }

  /** Kinetic clash impact punch */
  clashImpact() {
    this.tone(160, 52, 0.16, 'sawtooth', 0.085, 0);
    this.tone(540, 880, 0.12, 'triangle', 0.06, 0.02);
  }

  /** Shimmering 3-note arcane chord when a Special Relic activates */
  relicActivate() {
    const chord = [440, 659.25, 987.77];
    chord.forEach((freq, idx) => {
      this.tone(freq, freq * 1.03, 0.26, 'triangle', 0.055, idx * 0.055);
    });
    this.tone(1318.51, 1567.98, 0.3, 'sine', 0.035, 0.14);
  }

  /** Ascending pitch math blip for live stat calculation pills */
  statTick(step = 0) {
    const clamped = Math.max(0, Math.min(6, step));
    const base = 520 * Math.pow(1.16, clamped);
    this.tone(base, base * 1.12, 0.065, 'triangle', 0.055, 0);
    this.tone(base * 2, base * 2, 0.04, 'sine', 0.025, 0.012);
  }

  /** Escalating low-time alert beep (5s -> 1s: 720Hz -> 1040Hz) */
  lowTimeAlert(secLeft: number) {
    const clamped = Math.max(1, Math.min(5, secLeft));
    const freq = 720 + (5 - clamped) * 80;
    this.tone(freq, freq * 1.02, 0.085, 'triangle', 0.065, 0);
  }

  /** Heavy card knockout impact: low bass thud + crisp metallic snap */
  cardClashImpact() {
    const ctx = this.getCtx();
    if (!ctx) return;
    this.tone(125, 42, 0.22, 'sine', 0.13, 0);
    this.tone(185, 58, 0.15, 'sawtooth', 0.075, 0);
    this.tone(1480, 640, 0.085, 'triangle', 0.07, 0.012);

    const dur = 0.065;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }
}

export const soundEngine = new SoundEngine();
