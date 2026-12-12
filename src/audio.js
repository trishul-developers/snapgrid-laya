/**
 * 100% Offline Web Audio synthesis & haptics module.
 * Uses AudioContext timeline scheduling (ctx.currentTime + offset) instead of setTimeout.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume().catch(() => {});
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (
      this.enabled &&
      this.ctx &&
      this.ctx.state === 'suspended' &&
      typeof this.ctx.resume === 'function'
    ) {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(freq, type = 'sine', duration = 0.1, gainVal = 0.15, offsetSec = 0) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    try {
      const startTime = this.ctx.currentTime + offsetSec;
      const endTime = startTime + duration;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(gainVal, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, endTime);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors on already-disconnected nodes
        }
      };

      osc.start(startTime);
      osc.stop(endTime);
    } catch {
      // Ignore Web Audio errors in restricted environments
    }
  }

  pickup() {
    this.playTone(520, 'sine', 0.06, 0.12);
  }

  snapDrop() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    try {
      const startTime = this.ctx.currentTime;
      const endTime = startTime + 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, startTime);
      osc.frequency.exponentialRampToValueAtTime(80, endTime);
      gain.gain.setValueAtTime(0.25, startTime);
      gain.gain.exponentialRampToValueAtTime(0.01, endTime);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };

      osc.start(startTime);
      osc.stop(endTime);
    } catch {
      // Ignore Web Audio errors
    }
  }

  snapInvalid() {
    this.playTone(130, 'sawtooth', 0.12, 0.1);
  }

  lineClear(lineCount, combo = 1) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    // Gentle semitone pitch-shift upward as combo climbs (1x -> 2x -> 3x -> 4x+, capped cleanly at +7 semitones)
    const comboLevel = Number.isFinite(combo) ? combo : 1;
    const semitoneSteps = Math.min(Math.max(0, comboLevel - 1), 7);
    const baseFreq = 330 * Math.pow(2, semitoneSteps / 12);
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5, baseFreq * 2];
    const count = Math.min(4, lineCount + 1);
    for (let idx = 0; idx < count; idx++) {
      this.playTone(notes[idx], 'sine', 0.22, 0.2, idx * 0.06);
    }
  }

  layaFlowChirp() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    this.playTone(880, 'sine', 0.05, 0.08, 0);
    this.playTone(1174, 'sine', 0.05, 0.06, 0.04);
  }

  gameOver() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const notes = [392, 311, 261];
    for (let i = 0; i < notes.length; i++) {
      this.playTone(notes[i], 'triangle', 0.28, 0.25, i * 0.16);
    }
  }
}

export const haptics = {
  enabled: true,
  vibrate(pattern) {
    if (!this.enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) {
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore vibration errors
    }
  },
  pickup() {
    this.vibrate(12);
  },
  drop() {
    this.vibrate(25);
  },
  singleClear() {
    this.vibrate([30, 40, 50]);
  },
  multiClear() {
    this.vibrate([40, 30, 60, 30, 90]);
  },
  invalid() {
    this.vibrate([80, 50, 120]);
  },
};
