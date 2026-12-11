class WebAudioManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  click() { this.tone(520, 0.06, 'triangle'); }
  flip() { this.tone(680, 0.09, 'sine'); }
  win() { this.tone(660, 0.15, 'triangle'); setTimeout(() => this.tone(880, 0.25, 'triangle'), 120); }
  lose() { this.tone(300, 0.2, 'sawtooth', 0.05); }
  tick() { this.tone(440, 0.04, 'sine', 0.03); }
}

export const sound = new WebAudioManager();
