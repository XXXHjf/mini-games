(function () {
  'use strict';

  if (!window.DecompApp) {
    window.DecompApp = {};
  }

  var ctx = null;
  var master = null;
  var noiseBuffer = null;
  var lastKneadTime = 0;
  var lastCrackTime = 0;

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
        master.gain.value = 0.62;
        master.connect(ctx.destination);
      }
      if (!noiseBuffer) {
        var sampleRate = ctx.sampleRate || 44100;
        var length = Math.floor(sampleRate * 0.45);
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
    if (master && ctx) {
      try {
        master.gain.setTargetAtTime(muted ? 0 : 0.62, ctx.currentTime, 0.015);
      } catch (err) {
        master.gain.value = muted ? 0 : 0.62;
      }
    }
    return muted;
  }

  function toggleMute() {
    return setMuted(!isMuted());
  }

  function vibrate(pattern) {
    if (isMuted()) return false;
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

  function clamp01(value) {
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
  }

  function playNoiseBurst(audio, startTime, duration, filterType, freqStart, freqEnd, qValue, volume) {
    if (!noiseBuffer || !master) return;
    var src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = audio.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    }
    filter.Q.setValueAtTime(qValue, startTime);

    var gain = audio.createGain();
    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.008, duration * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.onended = function () {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    var offset = Math.random() * 0.2;
    src.start(startTime, offset, duration + 0.01);
  }

  function playTone(audio, startTime, duration, type, freqStart, freqEnd, volume) {
    if (!master) return;
    var osc = audio.createOscillator();
    var gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);
    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.01, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.onended = function () {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  function playPress(intensity, material) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var p = clamp01(intensity);
    var now = audio.currentTime;
    var isJelly = material === 'jelly' || material === 'jelly-crisp' || material === 'holo-crisp';
    var isVelvet = material === 'velvet';
    var startFreq = isJelly ? 235 + p * 68 : isVelvet ? 118 + p * 22 : 148 + p * 46;
    var endFreq = isJelly ? 96 : isVelvet ? 56 : 64;
    playTone(audio, now, 0.13 + p * 0.07, 'sine', startFreq, endFreq, 0.16 + p * 0.16);
    playTone(audio, now, 0.09, 'triangle', startFreq * 0.55, 48, 0.07 + p * 0.07);
    playNoiseBurst(
      audio,
      now,
      0.085 + p * 0.06,
      'lowpass',
      isVelvet ? 520 + p * 360 : isJelly ? 920 + p * 980 : 740 + p * 860,
      220,
      isJelly ? 2.1 : 1.0,
      0.075 + p * 0.11
    );
    return true;
  }

  function playKnead(intensity, speed) {
    var nowMs = Date.now();
    if (nowMs - lastKneadTime < 95) return false;
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    lastKneadTime = nowMs;
    var p = clamp01(intensity);
    var s = clamp01(speed);
    var now = audio.currentTime;
    var freq = 420 + p * 520 + s * 360;
    playNoiseBurst(audio, now, 0.065, 'bandpass', freq, Math.max(180, freq * 0.55), 2.2, 0.04 + p * 0.07 + s * 0.05);
    return true;
  }

  function playRelease(intensity, material) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var p = clamp01(intensity);
    if (p < 0.08) return false;
    var now = audio.currentTime;
    var isJelly = material === 'jelly' || material === 'jelly-crisp' || material === 'holo-crisp';
    var f0 = isJelly ? 165 : 132;
    var f1 = (isJelly ? 375 : 245) + p * 95;
    playTone(audio, now, 0.14 + p * 0.09, 'sine', f0, f1, 0.1 + p * 0.12);
    if (p > 0.28) {
      playTone(audio, now + 0.05, 0.11, 'sine', f1 * 0.72, f1 * 1.12, 0.045 + p * 0.045);
    }
    if (isJelly && p > 0.32) {
      playTone(audio, now + 0.11, 0.1, 'triangle', 260, 410 + p * 70, 0.032 + p * 0.04);
    }
    return true;
  }

  function playBurst(intensity, material) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var p = clamp01(intensity);
    var now = audio.currentTime;
    var isJelly = material === 'jelly' || material === 'jelly-crisp' || material === 'holo-crisp';
    // Juicy rubber/jelly pop
    playTone(audio, now, 0.14, 'sine', isJelly ? 360 : 280, 62, 0.26 + p * 0.08);
    playTone(audio, now + 0.01, 0.085, 'triangle', 620, 120, 0.14 + p * 0.06);
    playNoiseBurst(audio, now, 0.09, 'bandpass', 1400, 380, 1.4, 0.22 + p * 0.1);
    // Wet jelly droplet splashes
    var drops = 6;
    for (var i = 0; i < drops; i += 1) {
      var delay = 0.025 + i * 0.024 + Math.random() * 0.018;
      var baseF = 380 + Math.random() * 520;
      playTone(audio, now + delay, 0.055 + Math.random() * 0.03, 'sine', baseF, baseF * 1.85, 0.065 * (1 - i * 0.1));
    }
    return true;
  }

  function playCoalesce() {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    playTone(audio, now, 0.19, 'sine', 160, 420, 0.14);
    playTone(audio, now + 0.075, 0.16, 'sine', 290, 560, 0.09);
    playTone(audio, now + 0.145, 0.14, 'triangle', 420, 640, 0.055);
    return true;
  }

  function playCrackTick(intensity) {
    var nowMs = Date.now();
    if (nowMs - lastCrackTime < 120) return false;
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    lastCrackTime = nowMs;
    var p = clamp01(intensity);
    var now = audio.currentTime;
    playNoiseBurst(audio, now, 0.04, 'highpass', 2200 + p * 1200, 1400, 1.5, 0.11 + p * 0.12);
    playTone(audio, now, 0.032, 'triangle', 1200 + p * 500, 480, 0.06);
    return true;
  }

  function playShatter(intensity) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var p = clamp01(intensity);
    var now = audio.currentTime;
    playTone(audio, now, 0.11, 'triangle', 260, 74, 0.22 + p * 0.1);
    playNoiseBurst(audio, now, 0.065, 'highpass', 1900, 950, 1.1, 0.28 + p * 0.14);
    var pops = 5;
    for (var i = 0; i < pops; i += 1) {
      var delay = 0.012 + i * 0.018 + Math.random() * 0.014;
      var freq = 1800 + Math.random() * 2800;
      var vol = (0.14 + Math.random() * 0.1) * (0.75 + p * 0.25) * (1 - i * 0.11);
      playNoiseBurst(audio, now + delay, 0.032 + Math.random() * 0.025, 'bandpass', freq, freq * 0.72, 2.8, vol);
    }
    playTone(audio, now + 0.02, 0.07, 'sine', 960, 420, 0.08 + p * 0.05);
    return true;
  }

  function playUnlock(rarity) {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    var notes;
    if (rarity === 'legend') {
      notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    } else if (rarity === 'epic') {
      notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    } else if (rarity === 'rare') {
      notes = [440, 554.37, 659.25, 880];
    } else {
      notes = [523.25, 659.25, 783.99];
    }
    for (var i = 0; i < notes.length; i += 1) {
      var t = now + i * 0.068;
      var f = notes[i];
      playTone(audio, t, 0.34, 'triangle', f, f * 1.01, 0.14);
      playTone(audio, t + 0.008, 0.28, 'sine', f * 2, f * 2.01, 0.055);
    }
    return true;
  }

  function playSwitch() {
    var audio = ensureContext();
    if (!audio || audio.state !== 'running') return false;
    var now = audio.currentTime;
    playTone(audio, now, 0.085, 'sine', 340, 520, 0.12);
    return true;
  }

  window.DecompApp.AudioSynth = {
    unlock: unlock,
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMute: toggleMute,
    vibrate: vibrate,
    playPress: playPress,
    playKnead: playKnead,
    playRelease: playRelease,
    playCrackTick: playCrackTick,
    playShatter: playShatter,
    playBurst: playBurst,
    playCoalesce: playCoalesce,
    playUnlock: playUnlock,
    playSwitch: playSwitch
  };
})();
