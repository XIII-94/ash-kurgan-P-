import { GameState } from './state.js';

const SCALE_HZ = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 440.0];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterMusic = null;
    this.masterSfx = null;
    this.reverbNode = null;
    this.layerGains = { ambient: null, combat: null, boss: null };
    this.currentMode = 'ambient';
    this.loopTimer = null;
    this.step = 0;
    this.initialized = false;
    this.adMuted = false;
  }

  /** Внешний мьют на время рекламы или сворачивания VK WebView */
  setAdMuted(muted) {
    this.adMuted = Boolean(muted);
    if (!this.ctx) return;
    if (this.adMuted) {
      if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    } else if (!document.hidden && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterMusic = this.ctx.createGain();
      this.masterSfx = this.ctx.createGain();
      this.masterMusic.connect(this.ctx.destination);
      this.masterSfx.connect(this.ctx.destination);

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createReverbImpulse(2.2, 2.8);
      const revGain = this.ctx.createGain();
      revGain.gain.value = 0.38;
      this.reverbNode.connect(revGain);
      revGain.connect(this.masterSfx);

      ['ambient', 'combat', 'boss'].forEach((name) => {
        const g = this.ctx.createGain();
        g.gain.value = name === 'ambient' ? 0.6 : 0.0001;
        g.connect(this.masterMusic);
        this.layerGains[name] = g;
      });

      this.applyVolumes();
      this.initialized = true;
      this._bindVisibilityPause();
      this._startSequencer();
    } catch (_) {}
  }

  _bindVisibilityPause() {
    if (this._visBound) return;
    this._visBound = true;
    const syncAudioState = () => {
      if (!this.ctx) return;
      if (document.hidden || this.adMuted) {
        if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      } else {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', syncAudioState);
    window.addEventListener('blur', () => { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); });
    window.addEventListener('focus', () => { if (this.ctx && !document.hidden && !this.adMuted && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); });
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterMusic.gain.setTargetAtTime(GameState.settings.musicVol * 0.45, now, 0.08);
    this.masterSfx.gain.setTargetAtTime(GameState.settings.sfxVol * 0.8, now, 0.05);
  }

  setMusicMode(mode) {
    this.currentMode = mode;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const targets = {
      ambient: mode === 'ambient' ? 0.65 : 0.25,
      combat: mode === 'combat' || mode === 'boss' ? 0.55 : 0.0001,
      boss: mode === 'boss' ? 0.7 : 0.0001
    };
    Object.entries(targets).forEach(([k, val]) => {
      this.layerGains[k].gain.setTargetAtTime(val, now, 0.45);
    });
  }

  triggerSidechain(depth = 0.45) {
    if (!this.ctx || !this.masterMusic) return;
    const now = this.ctx.currentTime;
    const base = Math.max(0.001, GameState.settings.musicVol * 0.45);
    this.masterMusic.gain.cancelScheduledValues(now);
    this.masterMusic.gain.setValueAtTime(base * (1 - depth), now);
    this.masterMusic.gain.exponentialRampToValueAtTime(base, now + 0.32);
  }

  playTick() { this._tone(680, 0.035, 'triangle', 0.08, false); }
  playMatch(combo = 1) {
    const idx = Math.min(SCALE_HZ.length - 1, Math.max(0, combo));
    this._tone(SCALE_HZ[idx] * 2, 0.18, 'sine', 0.22, true);
    if (combo >= 2) this._tone(SCALE_HZ[Math.min(7, idx + 2)] * 2, 0.24, 'triangle', 0.16, true);
  }
  playHit(isCrit = false) {
    this.triggerSidechain(isCrit ? 0.6 : 0.35);
    this._noiseBurst(isCrit ? 0.22 : 0.12, isCrit ? 620 : 380, isCrit ? 0.38 : 0.24);
    this._tone(isCrit ? 110 : 85, 0.18, 'sawtooth', isCrit ? 0.32 : 0.2, false, 40);
    if (isCrit) this._tone(587.33, 0.28, 'triangle', 0.22, true);
  }
  playShield() { this._tone(440, 0.45, 'sine', 0.2, true); this._tone(659.25, 0.38, 'triangle', 0.12, true); }
  playHeal() { [0, 0.07, 0.14].forEach((d, i) => setTimeout(() => this._tone(SCALE_HZ[i + 3] * 1.5, 0.26, 'sine', 0.16, true), d * 1000)); }
  playLightning() { this.triggerSidechain(0.5); this._noiseBurst(0.28, 1800, 0.32); this._tone(920, 0.22, 'sawtooth', 0.18, true, 160); }
  playUltTick(charge) { this._tone(320 + charge * 45, 0.09, 'sine', 0.14, true); }

  playLevelUp() {
    if (!this.ctx) return;
    this.triggerSidechain(0.55);
    [293.66, 349.23, 440.0].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = i === 1 ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      osc.connect(filter); filter.connect(gain);
      gain.connect(this.reverbNode); gain.connect(this.masterSfx);
      osc.start(now); osc.stop(now + 1.5);
    });
  }

  playFatalBlow() {
    if (!this.ctx) return;
    this.triggerSidechain(0.75);
    this._noiseBurst(0.55, 420, 0.3);
    this._tone(146.83, 0.85, 'sine', 0.32, true, 55);
  }

  _createReverbImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _tone(freq, dur, type, vol, withReverb = false, slideTo = null) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain); gain.connect(this.masterSfx);
    if (withReverb && this.reverbNode) gain.connect(this.reverbNode);
    osc.start(now); osc.stop(now + dur + 0.02);
  }

  _noiseBurst(dur, cutoff, vol) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.masterSfx);
    src.start(now);
  }

  _startSequencer() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const s = this.step++;
      const now = this.ctx.currentTime;
      if (s % 4 === 0) {
        const note = SCALE_HZ[(s / 4) % SCALE_HZ.length];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = note;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        osc.connect(g); g.connect(this.layerGains.ambient);
        if (this.reverbNode) g.connect(this.reverbNode);
        osc.start(now); osc.stop(now + 1.55);
      }
      if (s % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(s % 4 === 0 ? 92 : 68, now);
        osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        osc.connect(g); g.connect(this.layerGains.combat);
        osc.start(now); osc.stop(now + 0.2);
      }
      if (s % 2 === 1) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth'; osc.frequency.value = 73.42;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'lowpass'; flt.frequency.value = 260;
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        osc.connect(flt); flt.connect(g); g.connect(this.layerGains.boss);
        osc.start(now); osc.stop(now + 0.36);
      }
    }, 360);
  }
}

export const Audio = new AudioEngine();
