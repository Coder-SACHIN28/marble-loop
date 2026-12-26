/* Marble Loop — Real Extracted AudioBuffer SFX Engine (with instant Web Audio Synth fallback) */
(function (root) {
  'use strict';

  const AudioCtx = root.AudioContext || root.webkitAudioContext;
  const PENT = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
  const CHIME_SEQ = [587.33, 783.99, 659.25, 880.00, 523.25, 659.25, 783.99, 659.25, 440.00, 587.33, 523.25, 659.25, 392.00, 440.00, 523.25, 0];

  const SFX_FILES = {
    conv_1: './assets_rea/audio/conv_1.mp3',
    conv_2: './assets_rea/audio/conv_2.mp3',
    conv_3: './assets_rea/audio/conv_3.mp3',
    conv_4: './assets_rea/audio/conv_4.mp3',
    target_1: './assets_rea/audio/target_1.mp3',
    target_2: './assets_rea/audio/target_2.mp3',
    target_3: './assets_rea/audio/target_3.mp3',
    target_4: './assets_rea/audio/target_4.mp3',
    box_click: './assets_rea/audio/box_click.mp3',
    box_unlock: './assets_rea/audio/box_unlock.mp3',
    box_burst: './assets_rea/audio/box_burst.mp3',
    tray_done: './assets_rea/audio/tray_done.mp3',
    tray_done2: './assets_rea/audio/tray_done2.mp3',
    combo_nice: './assets_rea/audio/combo_nice.mp3',
    combo_great: './assets_rea/audio/combo_great.mp3',
    combo_awesome: './assets_rea/audio/combo_awesome.mp3',
    combo_amazing: './assets_rea/audio/combo_amazing.mp3',
    combo_perfect: './assets_rea/audio/combo_perfect.mp3',
    win: './assets_rea/audio/win.mp3',
    click: './assets_rea/audio/click.mp3',
    powerup: './assets_rea/audio/powerup.mp3',
    retry: './assets_rea/audio/retry.mp3',
    coins: './assets_rea/audio/coins.mp3'
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxOn = true;
      this.musicOn = true;
      this.adMuted = false;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.buffers = {};
      this.activeSources = new Set();
      this.activeSfxOscs = new Set();
      this.loadedStarted = false;
      // Round-robin variation indices mirroring Unity AudioManager
      this.convIdx = 0;
      this.targetIdx = 0;
      this.trayIdx = 0;
    }

    unlock() {
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = (this.adMuted || (!this.sfxOn && !this.musicOn)) ? 0 : 0.78;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this._syncMasterGain();
      const optInRea = (() => {
        try {
          if (new URLSearchParams(root.location?.search || '').get('rea') === '1') return true;
          return root.localStorage?.getItem('ml_rea') === '1';
        } catch { return false; }
      })();
      if (!this.loadedStarted && optInRea && root.location?.protocol?.startsWith('http')) {
        this.loadedStarted = true;
        this._preloadSamples();
      }
      if (this.musicOn && !this.adMuted && !this.bgmTimer) this.startMusic();
    }

    _preloadSamples() {
      for (const [key, url] of Object.entries(SFX_FILES)) {
        fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => (ab && this.ctx ? this.ctx.decodeAudioData(ab) : null))
          .then((buf) => { if (buf) this.buffers[key] = buf; })
          .catch(() => {});
      }
    }

    _playBuf(key, vol = 0.7, rate = 1.0) {
      if (!this.sfxOn || this.adMuted || !this.ctx || !this.master || this.ctx.state !== 'running') return false;
      const buf = this.buffers[key];
      if (!buf) return false;
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = rate;
      gain.gain.value = vol;
      src.connect(gain);
      gain.connect(this.master);
      this.activeSources.add(src);
      src.onended = () => this.activeSources.delete(src);
      src.start(0);
      return true;
    }

    _syncMasterGain() {
      const muted = this.adMuted || (!this.sfxOn && !this.musicOn);
      if (muted) {
        this.stopMusic();
        for (const s of this.activeSources) {
          try { s.stop(0); } catch {}
        }
        this.activeSources.clear();
        for (const o of this.activeSfxOscs) {
          try { o.stop(0); } catch {}
        }
        this.activeSfxOscs.clear();
      }
      if (this.master && this.ctx) {
        const g = this.master.gain;
        if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(this.ctx.currentTime);
        if (typeof g.setValueAtTime === 'function') g.setValueAtTime(muted ? 0 : 0.78, this.ctx.currentTime);
        else g.value = muted ? 0 : 0.78;
      }
    }

    setSfx(on) {
      this.sfxOn = !!on;
      if (!this.sfxOn) {
        for (const s of this.activeSources) {
          try { s.stop(0); } catch {}
        }
        this.activeSources.clear();
        for (const o of this.activeSfxOscs) {
          try { o.stop(0); } catch {}
        }
        this.activeSfxOscs.clear();
      }
      this._syncMasterGain();
    }
    setMusic(on) {
      this.musicOn = !!on;
      if (!this.musicOn) this.stopMusic();
      else if (this.ctx && !this.adMuted) this.startMusic();
      this._syncMasterGain();
    }
    setAdMuted(muted) {
      this.adMuted = !!muted;
      this._syncMasterGain();
      if (!this.adMuted && this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        if (this.musicOn && !this.bgmTimer) this.startMusic();
      }
    }

    startMusic() {
      if (!AudioCtx || !this.musicOn || this.bgmTimer) return;
      this.bgmTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || !this.musicOn || this.adMuted) return;
        const f = CHIME_SEQ[this.bgmStep % CHIME_SEQ.length];
        this.bgmStep++;
        if (!f) return;
        this._tone(f, 0.032, 0.24, 'sine');
        if (this.bgmStep % 4 === 1) this._tone(f * 0.5, 0.024, 0.3, 'triangle');
      }, 310);
    }
    stopMusic() { if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; } }

    _tone(freq, peak, dur, type = 'triangle', delay = 0, trackSfx = false) {
      if (!this.ctx || !this.master || this.ctx.state !== 'running' || this.adMuted) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      if (trackSfx) {
        this.activeSfxOscs.add(osc);
        osc.onended = () => this.activeSfxOscs.delete(osc);
      }
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _sfxTone(freq, peak, dur, type = 'triangle', delay = 0) {
      if (!this.sfxOn) return;
      this._tone(freq, peak, dur, type, delay, true);
    }

    playBeltDrop() {
      const k = `conv_${(this.convIdx++ % 4) + 1}`;
      if (!this._playBuf(k, 0.38, 0.96 + Math.random() * 0.1)) {
        this._sfxTone(520 + Math.random() * 60, 0.045, 0.05, 'sine');
      }
    }

    playBurst() {
      if (this._playBuf('box_burst', 0.65, 1.0)) {
        this._playBuf('box_click', 0.45, 1.0 + Math.random() * 0.08);
        return;
      }
      if (!this.sfxOn || this.adMuted || !this.ctx || this.ctx.state !== 'running') return;
      for (let i = 0; i < 6; i++) {
        this._sfxTone(340 + i * 52, 0.1, 0.075, 'sine', i * 0.03);
      }
    }

    playIceCrack() {
      this._sfxTone(1380, 0.13, 0.11, 'triangle', 0);
      this._sfxTone(1820, 0.09, 0.08, 'sine', 0.03);
    }

    playBoxUnlock() {
      if (!this._playBuf('box_unlock', 0.55, 1.0)) {
        this._sfxTone(660, 0.08, 0.09, 'sine', 0);
        this._sfxTone(880, 0.07, 0.12, 'triangle', 0.04);
      }
    }

    playSnap(holeIdx) {
      const k = `target_${(this.targetIdx++ % 4) + 1}`;
      const rate = 0.96 + holeIdx * 0.09;
      if (!this._playBuf(k, 0.58, rate)) {
        const f = PENT[Math.min(PENT.length - 1, 3 + holeIdx * 2)];
        this._sfxTone(f, 0.14, 0.15, 'triangle');
      }
    }

    playTrayClear(combo) {
      const tk = (this.trayIdx++ % 2 === 0) ? 'tray_done' : 'tray_done2';
      const didTray = this._playBuf(tk, 0.65, Math.min(1.22, 1 + (combo - 1) * 0.04));
      if (!didTray) {
        [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => this._sfxTone(f, 0.11, 0.28, 'triangle', i * 0.04));
      }
      // Play studio Combo stinger (or ascending sparkle chime online!)
      const tiers = [null, 'combo_nice', 'combo_great', 'combo_awesome', 'combo_amazing', 'combo_perfect'];
      const ck = tiers[Math.min(5, Math.max(0, combo))];
      if (ck && combo >= 2) {
        if (!this._playBuf(ck, 0.72, 1.0)) {
          const base = 784 + Math.min(4, combo - 2) * 110;
          this._sfxTone(base, 0.09, 0.18, 'sine', 0.12);
          this._sfxTone(base * 1.25, 0.08, 0.24, 'triangle', 0.17);
        }
      }
    }

    playLocked() {
      if (!this.sfxOn || this.adMuted || !this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.exponentialRampToValueAtTime(108, t + 0.09);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain); gain.connect(this.master);
      this.activeSfxOscs.add(osc);
      osc.onended = () => this.activeSfxOscs.delete(osc);
      osc.start(t); osc.stop(t + 0.11);
    }

    playBooster(kind) {
      if (kind === 'vacuum') {
        this._sfxTone(320, 0.12, 0.14, 'sine', 0);
        this._sfxTone(540, 0.12, 0.14, 'triangle', 0.05);
        this._sfxTone(820, 0.11, 0.18, 'sine', 0.10);
        this._sfxTone(1174, 0.10, 0.22, 'triangle', 0.15);
        return;
      }
      if (kind === 'hammer') {
        this._sfxTone(150, 0.18, 0.14, 'triangle', 0);
        this._sfxTone(1480, 0.11, 0.16, 'sine', 0.03);
        this._sfxTone(1975, 0.08, 0.14, 'triangle', 0.07);
        return;
      }
      if (!this._playBuf('powerup', 0.72, 1.0)) {
        [440, 587.33, 739.99, 880, 1174.66].forEach((f, i) => this._sfxTone(f, 0.11, 0.24, 'sine', i * 0.048));
      }
    }

    playWin() {
      const a = this._playBuf('win', 0.78, 1.0);
      this._playBuf('coins', 0.55, 1.0);
      if (!a) {
        const n = [587.33, 739.99, 880.0, 1174.66, 880.0, 1174.66];
        [0, 0.09, 0.18, 0.30, 0.44, 0.56].forEach((d, i) => this._sfxTone(n[i], 0.15, i === 5 ? 0.5 : 0.2, 'triangle', d));
      }
    }

    playFail() {
      if (!this._playBuf('retry', 0.7, 1.0)) {
        [330, 293.66, 246.94].forEach((f, i) => this._sfxTone(f, 0.11, 0.28, 'sawtooth', i * 0.14));
      }
    }

    playClick() {
      if (!this._playBuf('click', 0.52, 1.0)) this._sfxTone(680, 0.065, 0.065, 'sine');
    }
  }

  root.OrbFoundryAudio = SoundEngine;
})(window);
