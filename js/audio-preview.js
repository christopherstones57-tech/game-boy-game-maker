/* GB maker: Web Audio preview of the Game Boy tune and noise SFX.
   The exported ROM has its own APU engine; this is purely the browser preview. */
(function (global) {
  'use strict';

  var GBM = global.GBM = global.GBM || {};

  function AudioPreview(hooks) {
    hooks = hooks || {};
    this.getConfig = hooks.getConfig || function () {
      return {
        steps: GBM.Model.DEFAULT_TUNE,
        stepHolds: GBM.Model.DEFAULT_TUNE_HOLDS,
        bpm: 112,
        bassNotes: GBM.Model.DEFAULT_BASS_NOTES,
        bassTriggers: GBM.Model.DEFAULT_BASS_TRIGGERS
      };
    };
    this.shouldResumeLoop = hooks.shouldResumeLoop || function () { return false; };
    this.onChange = hooks.onChange || function () {};

    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.timer = null;
    this.mode = null; // 'loop' | 'once' | null
    this.stepIndex = 0;
    this.bassIndex = 0;
    this.stepsLeft = 0;
    this.nextStepTime = 0;
    this.active = [];
    this.supported = !!(global.AudioContext || global.webkitAudioContext);
  }

  AudioPreview.prototype.isSupported = function () {
    return this.supported;
  };

  AudioPreview.prototype.ensure = function () {
    if (!this.supported) return false;

    if (!this.ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      try {
        this.ctx = new AC();
      } catch (err) {
        this.supported = false;
        return false;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._makeNoiseBuffer();
      this.timer = global.setInterval(this._schedule.bind(this), 25);
    }

    if (this.ctx.state !== 'running') {
      try {
        var promise = this.ctx.resume();
        if (promise && promise.catch) promise.catch(function () {});
      } catch (err) { /* another gesture will try again */ }
    }

    return true;
  };

  AudioPreview.prototype._notify = function () {
    try { this.onChange(); } catch (err) { /* UI callback must never break sound */ }
  };

  AudioPreview.prototype._makeNoiseBuffer = function () {
    var ctx = this.ctx;
    var length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  };

  AudioPreview.prototype._stepSeconds = function (cfg) {
    var bpm = Number(cfg && cfg.bpm);
    if (!isFinite(bpm)) bpm = 112;
    bpm = Math.max(72, Math.min(180, Math.round(bpm)));
    return 60 / bpm / 4; // one sixteenth note
  };

  AudioPreview.prototype._tone = function (freq, time, duration, gainValue) {
    var ctx = this.ctx;
    if (!ctx || !freq) return;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainValue), time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.04, duration));

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + Math.max(0.05, duration) + 0.04);

    var item = { osc: osc, gain: gain };
    this.active.push(item);
    var self = this;
    osc.onended = function () {
      var index = self.active.indexOf(item);
      if (index !== -1) self.active.splice(index, 1);
      try { gain.disconnect(); } catch (err) { /* already disconnected */ }
    };
  };

  AudioPreview.prototype._scheduleStep = function (note, index, time, stepSec, cfg) {
    var model = GBM.Model;
    note = Math.max(0, Math.min(15, note | 0));
    var holds = cfg && cfg.stepHolds ? cfg.stepHolds : model.DEFAULT_TUNE_HOLDS;
    var held = !!(holds && holds[index]);
    if (note > 0) {
      var duration = Math.min(stepSec * 0.95, 0.19);
      if (held) {
        // The Game Boy envelope for a held step rings for up to 0.75 s.
        // Stop the preview tone at the next melody note, as pulse 1 would.
        duration = 0.75;
        var steps = cfg && cfg.steps ? cfg.steps : model.DEFAULT_TUNE;
        var total = GBM.Model.TUNE_STEPS;
        for (var ahead = 1; ahead < total; ahead++) {
          var nextNote = steps[(index + ahead) % total];
          if (nextNote) {
            var untilNext = ahead * stepSec;
            if (untilNext < duration) duration = untilNext;
            break;
          }
        }
      }
      this._tone(model.MELODY_FREQS[note], time, duration, 0.2);
    }

    var triggers = cfg && cfg.bassTriggers ? cfg.bassTriggers : model.DEFAULT_BASS_TRIGGERS;
    if (triggers && triggers[index]) {
      var notes = cfg && cfg.bassNotes && cfg.bassNotes.length ? cfg.bassNotes : model.DEFAULT_BASS_NOTES;
      var slot = this.bassIndex % notes.length;
      var noteIndex = Number(notes[slot]);
      if (!isFinite(noteIndex)) noteIndex = 0;
      noteIndex = Math.max(0, Math.min(model.BASS_FREQS.length - 1, Math.round(noteIndex)));
      this.bassIndex = (slot + 1) % notes.length;
      this._tone(model.BASS_FREQS[noteIndex], time, Math.min(stepSec * 3.2, 0.31), 0.14);
    }
  };

  AudioPreview.prototype._schedule = function () {
    if (!this.ctx || !this.mode) return;

    var cfg = this.getConfig() || {};
    var steps = cfg.steps || GBM.Model.DEFAULT_TUNE;
    var stepSec = this._stepSeconds(cfg);
    var now = this.ctx.currentTime;

    if (this.nextStepTime < now - 0.2) this.nextStepTime = now + 0.03;

    var guard = 0;
    var total = GBM.Model.TUNE_STEPS || 64;
    while (this.nextStepTime < now + 0.12 && guard++ < 32) {
      var idx = ((this.stepIndex % total) + total) % total;
      var note = steps[idx] == null ? 0 : steps[idx];
      this._scheduleStep(note, idx, this.nextStepTime, stepSec, cfg);
      this.stepIndex = (idx + 1) % total;

      if (this.mode === 'once') {
        this.stepsLeft--;
        if (this.stepsLeft <= 0) {
          this.mode = null;
          var resume = false;
          try { resume = !!this.shouldResumeLoop(); } catch (err) { resume = false; }
          if (resume) {
            this.mode = 'loop';
            this.stepIndex = 0;
            this.nextStepTime += stepSec;
          }
          this._notify();
          break;
        }
      }

      this.nextStepTime += stepSec;
    }
  };

  AudioPreview.prototype._silenceActive = function () {
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    var active = this.active;
    this.active = [];
    active.forEach(function (item) {
      try {
        item.gain.gain.cancelScheduledValues(now);
        item.gain.gain.setValueAtTime(0, now);
      } catch (err) { /* node already finished */ }
    });
  };

  AudioPreview.prototype.startLoop = function (reset) {
    if (!this.ensure()) return false;
    this._silenceActive();
    this.mode = 'loop';
    this.stepIndex = 0;
    this.bassIndex = 0;
    this.stepsLeft = 0;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this._schedule();
    this._notify();
    return true;
  };

  AudioPreview.prototype.playOnce = function () {
    if (!this.ensure()) return false;
    this._silenceActive();
    this.mode = 'once';
    this.stepIndex = 0;
    this.bassIndex = 0;
    this.stepsLeft = GBM.Model.TUNE_STEPS || 64;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this._schedule();
    this._notify();
    return true;
  };

  AudioPreview.prototype.stopMusic = function () {
    this.mode = null;
    this.bassIndex = 0;
    this.stepsLeft = 0;
    this._silenceActive();
    this._notify();
  };

  AudioPreview.prototype.isLooping = function () {
    return this.mode === 'loop';
  };

  AudioPreview.prototype.isAuditioning = function () {
    return this.mode === 'once';
  };

  AudioPreview.prototype.isMusicActive = function () {
    return this.mode != null;
  };

  AudioPreview.prototype.sfxStart = function () {
    if (!this.ensure()) return;
    var ctx = this.ctx;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.07);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.11);
  };

  AudioPreview.prototype._noiseBurst = function (frequency, gainValue, duration, q) {
    if (!this.ensure()) return;
    var ctx = this.ctx;
    var t = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q || 1;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.03);
  };

  AudioPreview.prototype.sfxCatch = function () {
    this._noiseBurst(1900, 0.28, 0.075, 1.1);
  };

  AudioPreview.prototype.sfxMiss = function () {
    this._noiseBurst(360, 0.28, 0.2, 0.9);
  };

  // The shot: a short, bright tick on the noise channel, like NR43 0x15 in the ROM.
  AudioPreview.prototype.sfxShoot = function () {
    this._noiseBurst(2600, 0.2, 0.06, 1.4);
  };

  GBM.AudioPreview = AudioPreview;
})(window);
