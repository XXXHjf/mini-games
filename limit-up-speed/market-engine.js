(() => {
  'use strict';

  const duration = 30;
  const samplesPerSecond = 60;
  const candleSeconds = 0.8;
  const samplesPerCandle = candleSeconds * samplesPerSecond;

  const assets = [
    { name: '摸鱼算力', code: 'SIM-801' }, { name: '奶茶量子', code: 'SIM-204' },
    { name: '宇宙煎饼', code: 'SIM-667' }, { name: '喵星飞船', code: 'SIM-518' },
    { name: '赛博烤冷面', code: 'SIM-309' }, { name: '电子锦鲤', code: 'SIM-777' },
    { name: '熬夜发电', code: 'SIM-404' }, { name: '火箭螺蛳粉', code: 'SIM-912' },
  ];

  // Each row holds the end time, phase name, target change, oscillation and heat.
  // All four scripts guarantee: fast opening surge (<3s), dramatic crash scare (~10s), and intense finale.
  const scripts = [
    { name: '深水反核局', phases: [
      [2.6, '开局抢筹', 4.8, 0.62, 0.80],
      [5.0, '诱多冲高', 7.4, 0.68, 0.88],
      [9.8, '核按钮跳水', -9.2, 0.90, 0.98],
      [12.2, '深水震荡', -7.6, 0.58, 0.72],
      [16.5, '暴力反核', 3.8, 0.96, 0.94],
      [19.2, '分歧蓄力', 1.6, 0.48, 0.56],
      [23.0, '冲刺涨停', 10, 0.58, 1],
      [26.8, '涨停封板', 10, 0, 1],
      [30, '炸板回落', 3.5, 0.82, 0.94],
    ] },
    { name: '旱地拔葱局', phases: [
      [2.7, '闪电拉升', 5.2, 0.58, 0.78],
      [6.5, '高位洗盘', 2.4, 0.66, 0.64],
      [10.2, '骤然跳水', -5.8, 0.86, 0.95],
      [13.0, '急刹横盘', -4.2, 0.38, 0.52],
      [17.6, '旱地拔葱', 7.8, 0.84, 0.94],
      [20.4, '回踩换手', 4.5, 0.46, 0.66],
      [23.8, '冲刺涨停', 10, 0.52, 1],
      [27.0, '涨停封板', 10, 0, 1],
      [30, '尾盘抢板', 7.6, 0.60, 0.88],
    ] },
    { name: '过山车炸板局', phases: [
      [2.6, '火箭发射', 6.1, 0.66, 0.85],
      [6.2, '冲刺涨停', 10, 0.56, 0.99],
      [8.4, '涨停封板', 10, 0, 1],
      [11.4, '炸板核弹', -6.2, 0.92, 1],
      [14.8, '恐慌跌停', -10, 0.68, 0.92],
      [16.8, '跌停停驻', -10, 0, 0.86],
      [21.6, '地天反抽', 5.9, 0.88, 0.96],
      [25.8, '高空跳水', -5.4, 0.82, 0.88],
      [30, '末秒决战', 4.2, 0.78, 0.92],
    ] },
    { name: '连板逼空局', phases: [
      [2.5, '开局抢板', 5.4, 0.60, 0.82],
      [5.8, '首波冲板', 10, 0.52, 0.98],
      [8.1, '涨停封板', 10, 0, 1],
      [10.9, '炸板砸盘', -2.8, 0.86, 0.98],
      [14.8, '强势承接', 4.6, 0.68, 0.82],
      [18.4, '分歧洗盘', 1.9, 0.56, 0.68],
      [23.0, '二波回封', 10, 0.54, 1],
      [27.0, '涨停封板', 10, 0, 1],
      [30, '疯狂换手', 9.6, 0.64, 0.96],
    ] },
  ];

  function pickIndex(count, previous) {
    if (previous === undefined) return Math.floor(Math.random() * count);
    const index = Math.floor(Math.random() * (count - 1));
    return index >= previous ? index + 1 : index;
  }

  function create(previous) {
    const assetIndex = pickIndex(assets.length, previous ? previous.assetIndex : undefined);
    const scriptIndex = pickIndex(scripts.length, previous ? previous.scriptIndex : undefined);
    const script = scripts[scriptIndex];
    const phases = script.phases.map(([end, label, target, swing, heat], index) => ({
      start: index ? script.phases[index - 1][0] : 0,
      from: index ? script.phases[index - 1][2] : 0,
      end, label, target, swing, heat,
      seed: Math.random() * Math.PI * 2,
    }));
    const points = [];
    const candles = [];
    let nextSample = 0;

    function read(time) {
      const matchedPhase = phases.find(segment => time < segment.end);
      const phase = matchedPhase !== undefined ? matchedPhase : phases[phases.length - 1];
      const progress = (time - phase.start) / (phase.end - phase.start);
      const sealed = phase.from === phase.target && Math.abs(phase.target) === 10;
      const pace = phase.target === 10 ? Math.pow(progress, 1.3) : progress;
      const trend = phase.from + (phase.target - phase.from) * pace * pace * (3 - 2 * pace);
      const envelope = Math.sin(progress * Math.PI);
      const frenzy = (time < 3 || time > duration - 3) ? 1.35 : 1;
      const steps = Math.sin(time * 8.7 + phase.seed) * 0.54 +
        Math.sin(time * 17.1 + phase.seed) * 0.24 +
        Math.sin(time * 31.3 + phase.seed * 1.7) * 0.14 * frenzy;
      const momentum = Math.max(0, Math.min((trend - 6.0) / 4.0, 1));
      const pulse = momentum * (0.42 + 0.28 * Math.sin(time * 24));
      const movement = trend + envelope * (phase.swing * steps + pulse);
      const change = sealed ? phase.target : Math.max(-9.98, Math.min(movement, 9.98));
      const price = 100 + change;
      const isLimitUp = change === 10;

      return {
        time, price, pct: Math.round(change * 100) / 100,
        heat: Math.min(1, phase.heat * (0.82 + envelope * 0.18) + momentum * (0.07 + Math.sin(time * 11) * 0.04)),
        phaseLabel: phase.label, isLimitUp, isLimitDown: change === -10, isNearLimitUp: change >= 7.5,
      };
    }

    function advance(elapsed) {
      const time = Math.max(0, Math.min(duration, elapsed));
      const sampleThrough = Math.floor(time * samplesPerSecond);
      while (nextSample <= sampleThrough) {
        const sample = read(nextSample / samplesPerSecond);
        const { price } = sample;
        points.push({ time: sample.time, price });
        const index = Math.floor(nextSample / samplesPerCandle);
        if (candles[index]) {
          const candle = candles[index];
          candle.high = Math.max(candle.high, price);
          candle.low = Math.min(candle.low, price);
          candle.close = price;
        } else {
          candles.push({ time: sample.time, open: price, high: price, low: price, close: price });
        }
        nextSample += 1;
      }
      return read(time);
    }

    return { asset: assets[assetIndex], assetIndex, scriptName: script.name, scriptIndex, points, candles, advance };
  }

  window.LimitUpEngine = { duration, candleSeconds, create };
})();
