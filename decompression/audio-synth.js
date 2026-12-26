(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var ctx = null;
  var master = null;
  var noiseBuffer = null;
  var lastRubTime = 0;
  var lastCrackClusterTime = 0;
  var lastVibrateTime = 0;
  var pendingCrackEnergy = 0;
  var pendingCrackSize = 0;
  var pendingCrackCount = 0;
  var crackFlushTimer = null;

  function getSharedAudio() {
    if (window.MiniGameShared && window.MiniGameShared.AudioEngine) {
      return window.MiniGameShared.AudioEngine;
    }
    return null;
  }

  function isMuted() {
    var shared = getSharedAudio();
    if (shared && typeof shared.isMuted === 'function') {
      return Boolean(shared.isMuted());
    }
    return false;
  }

  function ensureContext() {
    if (isMuted()) return null;
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      if (!ctx) {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = 0.56;
        master.connect(ctx.destination);
      }
      if (!noiseBuffer) {
        var sampleRate = ctx.sampleRate || 44100;
        var length = Math.floor(sampleRate * 0.5);
        var buf = ctx.createBuffer(1, length, sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < length; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
        noiseBuffer = buf;
      }
      if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    } catch (err) {
      return null;
    }
  }

  function unlock() {
    var shared = getSharedAudio();
    if (shared && typeof shared.unlock === 'function') {
      shared.unlock();
    }
    return Boolean(ensureContext());
  }

  function setMuted(value) {
    var shared = getSharedAudio();
    var muted = Boolean(value);
    if (shared && typeof shared.setMuted === 'function') {
      muted = shared.setMuted(muted);
    }
    if (muted && crackFlushTimer) {
      clearTimeout(crackFlushTimer);
      crackFlushTimer = null;
      pendingCrackCount = 0;
      pendingCrackEnergy = 0;
      pendingCrackSize = 0;
    }
    if (master && ctx) {
      try {
        master.gain.setTargetAtTime(muted ? 0 : 0.56, ctx.currentTime, 0.015);
      } catch (err) {
        master.gain.value = muted ? 0 : 0.56;
      }
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!isMuted());
  }

  function vibrate(pattern, forceCheck) {
    if (isMuted()) return false;
    var nowMs = Date.now();
    if (forceCheck !== false && nowMs - lastVibrateTime < 120) {
      return false;
    }
    lastVibrateTime = nowMs;
    var shared = getSharedAudio();
    if (shared && typeof shared.vibrate === 'function') {
      return shared.vibrate(pattern);
    }
    if (typeof navigator.vibrate === 'function') {
      try {
        return navigator.vibrate(pattern);
      } catch (err) {
        return false;
      }
    }
    return false;
  }

  function clamp01(v) {
    if (v < 0) return 0;
    if (v > 1) return 1;
    return v;
  }

  function playNoiseBurst(audio, startTime, duration, filterType, freqStart, freqEnd, qValue, volume) {
    if (!noiseBuffer || !master) return;
    try {
      var src = audio.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = audio.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(60, freqStart), startTime);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), startTime + duration);
      }
      filter.Q.setValueAtTime(Math.max(0.4, qValue), startTime);

      var gain = audio.createGain();
      gain.gain.setValueAtTime(0.0008, startTime);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), startTime + Math.min(0.005, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.onended = function () {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
      var offset = Math.random() * 0.25;
      src.start(startTime, offset, duration + 0.015);
    } catch (err) {
      // Never block physics on audio error
    }
  }

  function playTone(audio, startTime, duration, type, freqStart, freqEnd, volume) {
    if (!master) return;
    try {
      var osc = audio.createOscillator();
      var gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);
      gain.gain.setValueAtTime(0.0008, startTime);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, volume), startTime + Math.min(0.004, duration * 0.22));
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.onended = function () {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(startTime);
      osc.stop(startTime + duration + 0.015);
    } catch (err) {
      // ignore
    }
  }

  // Dry 20-45ms snap for wax fracture; clustered within 40ms
  function flushCrackCluster() {
    crackFlushTimer = null;
    if (pendingCrackCount <= 0 || isMuted()) {
      pendingCrackCount = 0;
      pendingCrackEnergy = 0;
      pendingCrackSize = 0;
      return;
    }
    var energy = clamp01(pendingCrackEnergy);
    var size = clamp01(pendingCrackSize);
    var count = pendingCrackCount;
    pendingCrackCount = 0;
    pendingCrackEnergy = 0;
    pendingCrackSize = 0;
    lastCrackClusterTime = Date.now();

    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return;
    var now = audio.currentTime;
    // Larger faces crack slightly lower & fuller; small shards crisper & thinner
    var baseFreq = 2650 - size * 1050 + (Math.random() - 0.5) * 180;
    var dur = 0.022 + size * 0.021;
    var vol = 0.14 + energy * 0.16;

    playNoiseBurst(audio, now, dur, 'bandpass', baseFreq, baseFreq * 0.52, 1.9, vol);
    playNoiseBurst(audio, now, dur * 0.72, 'highpass', baseFreq * 0.9, baseFreq * 0.65, 0.9, vol * 0.65);
    playTone(audio, now, 0.024 + size * 0.014, 'triangle', 760 - size * 340, 140, 0.09 + energy * 0.07);

    if (count > 1) {
      playNoiseBurst(audio, now + 0.011, 0.020, 'bandpass', baseFreq * 1.28, baseFreq * 0.75, 2.3, vol * 0.55);
    }

    if (size >= 0.48 || energy >= 0.65) {
      vibrate(14, true);
    }
  }

  function queueCrack(energy, sizeClass) {
    if (isMuted()) return false;
    var e = clamp01(energy);
    var s = clamp01(sizeClass);
    pendingCrackCount += 1;
    pendingCrackEnergy = Math.max(pendingCrackEnergy, Math.min(1, pendingCrackEnergy + e * 0.45 + 0.15));
    pendingCrackSize = Math.max(pendingCrackSize, s);

    var nowMs = Date.now();
    if (!crackFlushTimer) {
      var wait = Math.max(0, 40 - (nowMs - lastCrackClusterTime));
      if (wait === 0) {
        flushCrackCluster();
      } else {
        crackFlushTimer = setTimeout(flushCrackCluster, wait);
      }
    }
    return true;
  }

  function playPress(intensity, onWax) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var p = clamp01(intensity);
    var now = audio.currentTime;
    if (onWax) {
      // Firm crisp short tap on intact wax
      playTone(audio, now, 0.042, 'triangle', 260 + p * 80, 110, 0.09 + p * 0.06);
      playNoiseBurst(audio, now, 0.028, 'bandpass', 1400 + p * 500, 680, 1.5, 0.055 + p * 0.05);
    } else {
      // Low muted thump on peach clay
      playTone(audio, now, 0.095 + p * 0.04, 'sine', 115 + p * 28, 48, 0.13 + p * 0.09);
      playNoiseBurst(audio, now, 0.065, 'lowpass', 420 + p * 260, 180, 0.8, 0.055 + p * 0.06);
    }
    return true;
  }

  function playRub(intensity, speed, gritRatio) {
    var nowMs = Date.now();
    if (nowMs - lastRubTime < 75) return false;
    var s = clamp01(speed);
    if (s < 0.05) return false;
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    lastRubTime = nowMs;
    var p = clamp01(intensity);
    var grit = clamp01(gritRatio || 0);
    var now = audio.currentTime;

    // Duller muffled clay slide when dust is embedded/absent; sandier when surface dust is present
    var clayFreq = 300 + s * 280 + p * 180;
    playNoiseBurst(audio, now, 0.055, 'lowpass', clayFreq, Math.max(150, clayFreq * 0.65), 0.9, 0.022 + p * 0.032 + s * 0.022);
    if (grit > 0.04) {
      var gritFreq = 1800 + s * 1400 + (Math.random() - 0.5) * 400;
      playNoiseBurst(audio, now, 0.040, 'bandpass', gritFreq, gritFreq * 0.82, 2.2, (0.018 + s * 0.035) * grit);
    }
    return true;
  }

  function playPeel(detached) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    if (detached) {
      playNoiseBurst(audio, now, 0.034, 'bandpass', 2200, 1200, 2.0, 0.14);
      playTone(audio, now, 0.036, 'triangle', 540, 240, 0.07);
      vibrate(8, true);
    } else {
      playNoiseBurst(audio, now, 0.022, 'bandpass', 1500, 900, 1.8, 0.06);
    }
    return true;
  }

  function playSubdivide(sizeClass) {
    return queueCrack(0.55 + clamp01(sizeClass) * 0.25, Math.min(0.42, clamp01(sizeClass) * 0.55));
  }

  function playCrumble() {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    playNoiseBurst(audio, now, 0.028, 'bandpass', 3200 + Math.random() * 800, 2100, 2.8, 0.075);
    return true;
  }

  function playSwitch() {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    playTone(audio, now, 0.065, 'sine', 300, 420, 0.08);
    return true;
  }

  function stopContinuous() {
    lastRubTime = 0;
    if (crackFlushTimer) {
      clearTimeout(crackFlushTimer);
      crackFlushTimer = null;
      pendingCrackCount = 0;
      pendingCrackEnergy = 0;
      pendingCrackSize = 0;
    }
  }

  // Consume physics event batch without mutating physics
  function consumeEvents(events) {
    if (!events || events.length === 0 || isMuted()) return;
    for (var i = 0; i < events.length; i += 1) {
      var ev = events[i];
      if (!ev) continue;
      if (ev.type === 'crack') {
        queueCrack(ev.energy || 0.6, ev.sizeClass || 0.5);
      } else if (ev.type === 'peel') {
        playPeel(false);
      } else if (ev.type === 'detach') {
        playPeel(true);
      } else if (ev.type === 'subdivide') {
        playSubdivide(ev.sizeClass || 0.35);
      } else if (ev.type === 'crumble') {
        playCrumble();
      } else if (ev.type === 'press') {
        playPress(ev.intensity || 0.5, Boolean(ev.onWax));
      } else if (ev.type === 'rub') {
        playRub(ev.intensity || 0.4, ev.speed || 0.3, ev.grit || 0);
      }
    }
  }

  window.DecompApp.AudioSynth = {
    unlock: unlock,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,
    vibrate: vibrate,
    stopContinuous: stopContinuous,
    playPress: playPress,
    playRub: playRub,
    playPeel: playPeel,
    playSubdivide: playSubdivide,
    playCrumble: playCrumble,
    playSwitch: playSwitch,
    consumeEvents: consumeEvents
  };
})();
