const MUTE_KEY = 'tworivals:muted';

function readStoredMute(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

class WebAudioManager {
  private ctx: AudioContext | null = null;
  private _muted = readStoredMute();

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this._muted = value;
    try {
      window.localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }

  private getCtx(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, endFreq?: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + duration);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  click() { this.tone(520, 0.06, 'triangle'); }
  flip() { this.tone(680, 0.09, 'sine'); }
  matchChime() {
    this.tone(587, 0.1, 'triangle', 0.09);
    setTimeout(() => this.tone(880, 0.16, 'triangle', 0.09), 85);
  }
  missSound() {
    this.tone(240, 0.14, 'sine', 0.07, 170);
  }
  boxPop() {
    this.tone(520, 0.08, 'triangle', 0.1, 780);
  }
  /** Disc landing: short falling thunk. */
  drop() { this.tone(340, 0.12, 'triangle', 0.1, 140); }
  chessMove() { this.tone(240, 0.06, 'triangle', 0.09, 150); }
  chessCapture() { this.tone(380, 0.08, 'sawtooth', 0.07, 130); }
  chessCheck() {
    this.tone(740, 0.09, 'sine', 0.08);
    setTimeout(() => this.tone(980, 0.12, 'sine', 0.08), 70);
  }
  chessCastle() {
    this.tone(220, 0.06, 'triangle', 0.08, 150);
    setTimeout(() => this.tone(280, 0.07, 'triangle', 0.08, 180), 80);
  }
  chessPromote() {
    this.tone(440, 0.07, 'triangle', 0.09);
    setTimeout(() => this.tone(660, 0.09, 'triangle', 0.09), 65);
    setTimeout(() => this.tone(880, 0.14, 'triangle', 0.09), 130);
  }
  lowTimeTick() { this.tone(920, 0.045, 'square', 0.045); }
  connect4Drop() {
    this.tone(190, 0.05, 'triangle', 0.11, 95);
    setTimeout(() => this.tone(310, 0.035, 'sine', 0.06, 180), 45);
  }
  win() {
    this.tone(523, 0.14, 'triangle');
    setTimeout(() => this.tone(659, 0.14, 'triangle'), 110);
    setTimeout(() => this.tone(880, 0.3, 'triangle'), 220);
  }
  lose() {
    this.tone(392, 0.2, 'sawtooth', 0.05);
    setTimeout(() => this.tone(262, 0.35, 'sawtooth', 0.05), 180);
  }
  draw() { this.tone(440, 0.18, 'sine', 0.06); setTimeout(() => this.tone(440, 0.18, 'sine', 0.06), 200); }
  tick() { this.tone(440, 0.04, 'sine', 0.03); }
}

export const sound = new WebAudioManager();
