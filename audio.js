/* The Tree Above the Clouds — procedural audio (no assets required). */
(function (global) {
  'use strict';

  function now() { return performance.now() / 1000; }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.muted = false;
      this.ready = false;
      this.nextPluck = 0;
      this.pent = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
      this._wind = null;
    }

    init() {
      if (this.ready) { this.resume(); return; }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = 0.7;
        this.master.connect(ctx.destination);

        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.16;
        this.musicGain.connect(this.master);

        this._buildWind();
        this._buildPad();
        this.nextPluck = ctx.currentTime + 3;
        this.ready = true;
        this.resume();
      } catch (e) { /* audio is optional */ }
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    _noiseBuffer(seconds) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.5;
      }
      return buf;
    }

    _buildWind() {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(4);
      src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.11;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.045;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.06;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.musicGain);
      src.start();
      lfo.start();
      this._wind = g;
    }

    _buildPad() {
      const ctx = this.ctx;
      const freqs = [73.42, 110.0, 146.83, 220.0];
      freqs.forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = i % 2 ? 'sine' : 'triangle';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.024 / (i + 1);
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 600;
        o.connect(filt);
        filt.connect(g);
        g.connect(this.musicGain);
        o.start();
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.03 + i * 0.011;
        const lg = ctx.createGain();
        lg.gain.value = 0.009 / (i + 1);
        lfo.connect(lg);
        lg.connect(g.gain);
        lfo.start();
      });
    }

    tickMusic() {
      if (!this.ready || this.muted) return;
      const ctx = this.ctx;
      if (ctx.currentTime < this.nextPluck) return;
      const f = this.pent[Math.floor(Math.random() * this.pent.length)];
      this._pluck(f, 0.05, 2.6);
      this.nextPluck = ctx.currentTime + 4 + Math.random() * 9;
    }

    _pluck(freq, vol, dur) {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.musicGain);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    _tone(type, f0, f1, dur, vol, delay) {
      if (!this.ready || this.muted) return;
      const ctx = this.ctx;
      const t = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    _burst(vol, dur, freq, type) {
      if (!this.ready || this.muted) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer(dur + 0.1);
      const f = ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.value = freq || 900;
      f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.05);
    }

    play(name) {
      if (!this.ready || this.muted) return;
      switch (name) {
        case 'jump': this._tone('sine', 300, 560, 0.14, 0.09); break;
        case 'double': this._tone('triangle', 430, 820, 0.17, 0.09); break;
        case 'dash': this._burst(0.13, 0.22, 1500, 'highpass'); this._tone('sawtooth', 180, 70, 0.18, 0.035); break;
        case 'land': this._tone('triangle', 110, 48, 0.1, 0.07); break;
        case 'highjump': this._tone('sawtooth', 150, 780, 0.34, 0.06); this._tone('sine', 600, 1200, 0.25, 0.05); break;
        case 'dive': this._tone('sine', 620, 160, 0.24, 0.05); break;
        case 'crumble': this._burst(0.1, 0.3, 500, 'lowpass'); break;
        case 'hit': this._tone('square', 150, 55, 0.3, 0.09); this._burst(0.1, 0.2, 300, 'lowpass'); break;
        case 'act': this._tone('sine', 440, 440, 0.5, 0.07); this._tone('sine', 554.37, 554.37, 0.6, 0.05, 0.12); this._tone('sine', 659.25, 659.25, 0.9, 0.04, 0.24); break;
        case 'capture': this._tone('sawtooth', 90, 40, 1.4, 0.12); this._burst(0.14, 1.0, 220, 'lowpass'); this._tone('sine', 220, 110, 1.2, 0.06); break;
        case 'finish': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone('sine', f, f, 2.2, 0.07, i * 0.18)); break;
        case 'charm': this._tone('sine', 659.25, 659.25, 0.8, 0.05); this._tone('sine', 987.77, 987.77, 1.1, 0.04, 0.1); this._tone('triangle', 1318.51, 1318.51, 0.7, 0.025, 0.2); break;
        case 'ladder': this._tone('triangle', 300, 500, 0.5, 0.05); break;
        case 'portal': this._tone('sine', 700, 240, 0.7, 0.06); this._burst(0.08, 0.6, 1800, 'highpass'); break;
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
      return this.muted;
    }
  }

  global.AudioEngine = AudioEngine;
})(window);
