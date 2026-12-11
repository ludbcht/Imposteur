class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  playJoin() {
    this.playTone(523.25, 0.12, 'sine', 0.1, 0);
    this.playTone(659.25, 0.16, 'sine', 0.1, 0.08);
  }

  playPhaseShift() {
    this.playTone(392.0, 0.14, 'triangle', 0.1, 0);
    this.playTone(523.25, 0.22, 'triangle', 0.12, 0.1);
  }

  playNextTurn() {
    this.playTone(587.33, 0.11, 'sine', 0.1, 0);
  }

  playCountdownTick() {
    this.playTone(329.63, 0.15, 'triangle', 0.14, 0);
  }

  playRevealImpostor() {
    this.playTone(220, 0.28, 'sawtooth', 0.1, 0);
    this.playTone(207.65, 0.38, 'sawtooth', 0.1, 0.18);
  }

  playVictory() {
    this.playTone(523.25, 0.15, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.15, 'triangle', 0.12, 0.12);
    this.playTone(783.99, 0.28, 'triangle', 0.14, 0.24);
  }
}

export const soundEngine = new SoundEngine();
