/*
 * 坦克大战 · 音效引擎
 * 全部音效使用 Web Audio API 实时合成，不依赖任何外部音频文件。
 */
(function (global) {
  'use strict';

  const MUTE_KEY = 'tank-battle-muted';

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.muted = false;
      try {
        this.muted = localStorage.getItem(MUTE_KEY) === '1';
      } catch (e) {
        this.muted = false;
      }
    }

    ensure() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch (e) {
        this.ctx = null;
      }
      return this.ctx;
    }

    unlock() {
      const c = this.ensure();
      if (c && c.state === 'suspended') {
        c.resume().catch(function () {});
      }
    }

    setMuted(m) {
      this.muted = !!m;
      try {
        localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
      } catch (e) { /* 忽略存储异常 */ }
    }

    _noiseBuffer(c) {
      if (this.noiseBuf) return this.noiseBuf;
      const len = Math.floor(c.sampleRate * 1.0);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      return buf;
    }

    tone(freq, dur, opts) {
      if (this.muted) return;
      const c = this.ensure();
      if (!c) return;
      opts = opts || {};
      const type = opts.type || 'square';
      const vol = opts.vol == null ? 0.12 : opts.vol;
      const to = opts.to || null;
      const delay = opts.delay || 0;
      const attack = opts.attack == null ? 0.004 : opts.attack;
      try {
        const t0 = c.currentTime + delay;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = type;
        o.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g);
        g.connect(this.master);
        o.start(t0);
        o.stop(t0 + dur + 0.03);
      } catch (e) { /* 忽略音频异常 */ }
    }

    noise(dur, opts) {
      if (this.muted) return;
      const c = this.ensure();
      if (!c) return;
      opts = opts || {};
      const vol = opts.vol == null ? 0.25 : opts.vol;
      const freq = opts.freq || 1000;
      const to = opts.to || null;
      const q = opts.q == null ? 0.8 : opts.q;
      const type = opts.type || 'lowpass';
      const delay = opts.delay || 0;
      try {
        const t0 = c.currentTime + delay;
        const src = c.createBufferSource();
        src.buffer = this._noiseBuffer(c);
        const f = c.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(freq, t0);
        if (to) f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
        const g = c.createGain();
        g.gain.setValueAtTime(Math.max(0.0002, vol), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f);
        f.connect(g);
        g.connect(this.master);
        src.start(t0);
        src.stop(t0 + dur + 0.03);
      } catch (e) { /* 忽略音频异常 */ }
    }

    /* ---------- 具体音效 ---------- */

    click() {
      this.tone(700, 0.045, { type: 'square', vol: 0.05, to: 920 });
    }

    start() {
      const self = this;
      [392, 523, 659, 784].forEach(function (f, i) {
        self.tone(f, 0.12, { type: 'square', vol: 0.06, delay: i * 0.075 });
      });
    }

    shoot(isPlayer) {
      if (isPlayer) {
        this.tone(880, 0.09, { type: 'square', vol: 0.085, to: 260 });
        this.tone(1400, 0.04, { type: 'triangle', vol: 0.05, to: 600 });
      } else {
        this.tone(300, 0.11, { type: 'sawtooth', vol: 0.05, to: 130 });
      }
    }

    brick() {
      this.noise(0.1, { vol: 0.22, freq: 1600, to: 500, type: 'bandpass', q: 0.7 });
      this.tone(180, 0.06, { type: 'square', vol: 0.05, to: 90 });
    }

    steel() {
      this.tone(1250, 0.07, { type: 'triangle', vol: 0.07, to: 700 });
      this.noise(0.05, { vol: 0.08, freq: 3200, type: 'highpass' });
    }

    hitTank() {
      this.tone(320, 0.08, { type: 'square', vol: 0.09, to: 120 });
      this.noise(0.06, { vol: 0.1, freq: 900 });
    }

    shieldHit() {
      this.tone(1500, 0.09, { type: 'triangle', vol: 0.1, to: 900 });
      this.tone(900, 0.09, { type: 'sine', vol: 0.07, to: 1500, delay: 0.03 });
    }

    explode(big) {
      const d = big ? 0.55 : 0.32;
      this.noise(d, { vol: big ? 0.5 : 0.32, freq: big ? 1400 : 1800, to: 70, type: 'lowpass' });
      this.tone(big ? 110 : 150, d * 0.8, { type: 'sine', vol: big ? 0.34 : 0.2, to: 38 });
      if (big) this.noise(0.3, { vol: 0.18, freq: 300, delay: 0.08 });
    }

    powerup() {
      const self = this;
      [660, 880, 1108, 1318].forEach(function (f, i) {
        self.tone(f, 0.12, { type: 'triangle', vol: 0.1, delay: i * 0.06 });
      });
    }

    spawn() {
      this.tone(260, 0.3, { type: 'sine', vol: 0.06, to: 780 });
      this.tone(520, 0.3, { type: 'triangle', vol: 0.025, to: 1040 });
    }

    freeze() {
      const self = this;
      [1300, 1000, 760, 560].forEach(function (f, i) {
        self.tone(f, 0.18, { type: 'sine', vol: 0.08, delay: i * 0.05, to: f * 0.7 });
      });
    }

    pause() {
      this.tone(520, 0.08, { type: 'square', vol: 0.055 });
      this.tone(390, 0.1, { type: 'square', vol: 0.055, delay: 0.08 });
    }

    levelClear() {
      const self = this;
      [523, 659, 784, 1047, 1319].forEach(function (f, i) {
        self.tone(f, 0.16, { type: 'triangle', vol: 0.11, delay: i * 0.085 });
      });
    }

    gameOver() {
      const self = this;
      [392, 330, 262, 196, 131, 98].forEach(function (f, i) {
        self.tone(f, 0.3, { type: 'sawtooth', vol: 0.085, delay: i * 0.16, to: f * 0.92 });
      });
    }

    victory() {
      const self = this;
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
        self.tone(f, 0.2, { type: 'triangle', vol: 0.11, delay: i * 0.1 });
      });
      [262, 330, 392].forEach(function (f, i) {
        self.tone(f, 0.6, { type: 'sine', vol: 0.06, delay: 0.72 + i * 0.1 });
      });
    }
  }

  global.SoundFX = SoundFX;
})(window);
