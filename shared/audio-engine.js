(() => {
  'use strict';

  if (window.MiniGameShared === undefined || window.MiniGameShared === null) {
    window.MiniGameShared = {};
  }
  const shared = window.MiniGameShared;
  let context;
  let master;
  let muted = false;

  function needsUnlock() {
    return !muted && (context ? context.state !== 'running' : Boolean(window.AudioContext || window.webkitAudioContext));
  }

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || muted) return false;
    try {
      if (!context) {
        const audio = new Audio();
        master = audio.createGain();
        master.gain.value = 0.58;
        master.connect(audio.destination);
        context = audio;
      }
      if (context.state !== 'running') {
        context.resume().catch(error => {
          console.warn('[AudioEngine] resume', { name: error.name });
        });
      }
      return true;
    } catch (error) {
      console.warn('[AudioEngine] unlock', { name: error.name });
      return false;
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.58, context.currentTime, 0.012);
    return muted;
  }

  function vibrate(pattern) {
    if (typeof navigator.vibrate !== 'function') return false;
    try {
      return navigator.vibrate(pattern);
    } catch (error) {
      console.warn('[AudioEngine] vibrate', { name: error.name });
      return false;
    }
  }

  function play(voices) {
    if (muted || !context || context.state !== 'running') return false;
    const now = context.currentTime;
    for (const [offset, length, frequency, endFrequency, shape, volume] of voices) {
      const start = now + offset;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + length);
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + length);
    }
    return true;
  }

  function comboPitch(combo) {
    const step = Math.max(0, Math.min(Number(combo) || 0, 12));
    return Math.pow(2, step / 12);
  }

  function playBuy(combo) {
    const lift = comboPitch(combo);
    return play([
      [0, 0.075, 430 * lift, 590 * lift, 'triangle', 0.15],
      [0.032, 0.10, 650 * lift, 860 * lift, 'sine', 0.17],
    ]);
  }

  function playProfit(intensity, combo) {
    const gainLift = 1 + Math.max(0, Math.min(intensity || 0, 1)) * 0.2;
    const lift = gainLift * comboPitch(combo);
    return play([
      [0, 0.18, 523 * lift, 540 * lift, 'triangle', 0.17],
      [0.032, 0.21, 659 * lift, 682 * lift, 'sine', 0.15],
      [0.062, 0.24, 784 * lift, 830 * lift, 'triangle', 0.14],
      [0.09, 0.22, 1046 * lift, 1090 * lift, 'sine', 0.11],
    ]);
  }

  const playLoss = () => play([
    [0, 0.16, 247, 122, 'triangle', 0.19],
    [0.050, 0.14, 171, 78, 'sine', 0.14],
  ]);

  const playSurge = () => play([
    [0, 0.12, 440, 660, 'triangle', 0.16],
    [0.055, 0.14, 660, 990, 'sine', 0.16],
    [0.11, 0.2, 880, 1320, 'triangle', 0.13],
  ]);

  const playCrash = () => play([
    [0, 0.18, 310, 98, 'sawtooth', 0.12],
    [0.02, 0.28, 196, 62, 'triangle', 0.22],
    [0.12, 0.22, 155, 58, 'sine', 0.16],
  ]);

  const playLimitUp = () => play([
    [0, 0.30, 131, 65, 'triangle', 0.25],
    [0.015, 0.22, 523, 740, 'triangle', 0.15],
    [0.055, 0.24, 784, 1046, 'triangle', 0.14],
    [0.105, 0.26, 1046, 1318, 'sine', 0.16],
    [0.155, 0.30, 1318, 1568, 'sine', 0.12],
  ]);

  const playBreakLimit = () => play([
    [0, 0.09, 1480, 420, 'sawtooth', 0.11],
    [0.035, 0.22, 520, 118, 'triangle', 0.20],
    [0.095, 0.24, 240, 72, 'sine', 0.17],
  ]);

  function playCountdownTick(urgent, second) {
    const step = second === 1 ? 1.32 : second === 2 ? 1.16 : second === 3 ? 1.04 : 1;
    const base = (urgent ? 1100 : 820) * step;
    return play([
      [0, urgent ? 0.095 : 0.055, base, base * 0.56, 'sine', urgent ? 0.18 : 0.15],
    ]);
  }

  const playFinish = positive => positive ? playProfit(1, 3) : play([
    [0, 0.21, 330, 261, 'sine', 0.17],
    [0.11, 0.25, 262, 196, 'triangle', 0.13],
  ]);

  shared.AudioEngine = {
    unlock, needsUnlock, setMuted, isMuted: () => muted, toggleMute: () => setMuted(!muted), vibrate,
    playBuy, playProfit, playLoss, playSurge, playCrash, playLimitUp, playBreakLimit, playCountdownTick, playFinish,
  };
})();
