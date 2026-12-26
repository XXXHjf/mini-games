(() => {
  'use strict';

  const { ViewportGuard, AudioEngine, PlatformAdapter } = window.MiniGameShared;
  const Engine = window.LimitUpEngine;
  const { points, percent } = Engine;
  const byId = id => document.getElementById(id);
  const chart = window.LimitUpChart.create(byId('canvas'));
  const ui = {};
  for (const element of document.querySelectorAll('[id]')) ui[element.id] = element;
  const trade = ui.trade;
  const recordKey = 'limit-up-speed:' + Engine.rules + ':high-score';
  const drawKey = 'limit-up-speed:' + Engine.batch + ':draw';
  const requested = new URLSearchParams(location.search).get('sample');
  const fixed = Engine.samples.find(sample => sample.id === requested);
  let pickingState;
  try {
    pickingState = JSON.parse(PlatformAdapter.getStorageItem(drawKey, 'null'));
  } catch (error) {
    pickingState = null;
  }
  const picker = Engine.picker(Engine.samples, Engine.first, pickingState, Math.random);
  let round;
  let shown;
  let shownSkip;
  let animation;
  let clockFrom = null;
  let activeMs = 0;
  let heard = 0;
  let lastSound = -Infinity;
  let renderedDays = -1;
  let resultShown;
  let clockSecond;
  let storageWrites = Promise.resolve();

  ViewportGuard.install();
  function text(id, value) {
    const string = String(value);
    if (ui[id].textContent !== string) ui[id].textContent = string;
  }

  function tone(id, number, limit) {
    const value = limit ? 'limit' : number > 0 ? 'up' : number < 0 ? 'down' : 'flat';
    if (ui[id].dataset.tone !== value) ui[id].dataset.tone = value;
  }

  function inert(value) {
    if ('inert' in ui.gameplay) ui.gameplay.inert = value;
    if (value) ui.gameplay.setAttribute('aria-hidden', 'true');
    else ui.gameplay.removeAttribute('aria-hidden');
    trade.tabIndex = value ? -1 : 0;
    ui.skip.tabIndex = value ? -1 : 0;
    ui.mute.tabIndex = value ? -1 : 0;
  }

  function visibleTime() {
    if (clockFrom === null) return Math.floor(activeMs / 10);
    return Math.floor((activeMs + Math.max(0, performance.now() - clockFrom)) / 10);
  }

  function playReceipts(frame) {
    const latest = round.receipts.slice(heard).reverse().find(item =>
      ['buy', 'fill', 'break-fill', 'sell', 'queue', 'unlocked', 'cancel', 'reserve', 'unreserve'].includes(item.kind));
    heard = round.receipts.length;
    if (!latest || latest.day !== frame.day || frame.tick - latest.tick > 30 ||
        frame.active - lastSound < 8 || AudioEngine.isMuted()) return;
    lastSound = frame.active;
    const transaction = ['buy', 'fill', 'break-fill', 'sell'].includes(latest.kind);
    if (latest.kind === 'sell' && latest.gain > 0) AudioEngine.playProfit(latest.gain / 700);
    else if (latest.kind === 'sell' && latest.gain < 0) AudioEngine.playLoss();
    else if (transaction) AudioEngine.playBuy(0);
    else AudioEngine.playCountdownTick(false, 5);
    AudioEngine.vibrate(transaction ? 16 : 8);
  }

  function dayStrip(node, days, inResult) {
    node.textContent = '';
    for (let day = 0; day < 5; day++) {
      const record = days[day];
      const item = document.createElement('li');
      const first = document.createElement('strong');
      const second = document.createElement('small');
      if (record) {
        if (record.sealed) item.dataset.sealed = 'true';
        first.textContent = inResult ? record.action : percent(record.q);
        second.textContent = inResult ? points(record.change) : record.held ? '持仓' : '空仓';
        item.setAttribute('aria-label', '第 ' + (day + 1) + ' 天，' + (record.sealed ? '收板，' : '') +
          record.action + '，' + percent(record.q) + '，' + points(record.change) + ' 分');
      } else {
        first.textContent = '—';
        item.setAttribute('aria-label', '第 ' + (day + 1) + ' 天尚未收盘');
      }
      item.appendChild(first);
      item.appendChild(second);
      node.appendChild(item);
    }
  }

  function render(frame) {
    shown = frame.action;
    shownSkip = frame.skip;
    ui.skip.hidden = !shownSkip;
    ui.gameplay.dataset.closed = String(frame.closed);
    trade.dataset.side = shown.side;
    trade.setAttribute('aria-disabled', String(shown.id === 'none'));
    text('trade-label', shown.label);
    text('trade-detail', shown.detail);
    text('clock', (Math.ceil((Engine.dayTicks - frame.tick) / 10) / 10).toFixed(1));
    text('day-count', '第 ' + (frame.day + 1) + ' / 5 天');
    text('phase', frame.phase);
    tone('phase', frame.q, frame.q === 1000);
    tone('quote', frame.q, frame.q === 1000);
    text('change', percent(frame.q).slice(0, -1));
    text('price', frame.price.toFixed(2));
    text('base-price', '昨收 ' + frame.previousClose.toFixed(2));
    text('opening-note', frame.openingNote);
    text('score', points(frame.score));
    tone('score', frame.score);
    text('position-label', frame.holding ? (frame.closed ? '收盘持仓' :
      frame.holding.fresh ? '今日买入' : frame.q === -1000 ? '跌停锁仓' : '持仓可卖') :
      frame.queued ? '排队' : '空仓');
    text('position-value', frame.holding ? points(frame.holding.floating) : '—');
    tone('position-value', frame.holding ? frame.holding.floating : 0);
    text('receipt', frame.status);
    text('depth', frame.depth ? '模拟封单 · ' + frame.depth : '');
    ui.chart.classList.toggle('is-sealed', frame.q === 1000 && !frame.closed);
    if (renderedDays !== frame.days.length) {
      dayStrip(ui.days, frame.days, false);
      renderedDays = frame.days.length;
    }
    chart.draw(frame);
  }

  function persist(operation) {
    storageWrites = storageWrites.then(operation).catch(() => {});
  }

  function showResult(frame) {
    if (resultShown) return;
    resultShown = true;
    const completed = round;
    const result = frame.result;
    const source = completed.sample.id === Engine.practice.id ? '纯模拟练习局' : '纯模拟';
    const roi = percent(result.score);
    text('result-match', completed.sample.name + ' · ' + source);
    text('result-title', result.title);
    text('result-story', result.story);
    text('result-score', points(result.score));
    tone('result-score', result.score);
    text('result-return', '10,000 → ' + result.value.toLocaleString('en-US') + '（' + roi + '）');
    tone('result-return', result.score);
    text('result-boards', result.longest + ' 板');
    text('result-trades', result.sells);
    text('result-win', result.sells ? Math.round(result.wins / result.sells * 100) + '%' : '—');
    text('result-best', result.best === null ? '—' : points(result.best));
    ui['mark-to-market'].hidden = !result.estimated;
    dayStrip(ui['result-days'], frame.days, true);
    text('share-text', '我在虚构标的「' + completed.sample.name + '」五天 ' + points(result.score) +
      ' 模拟积分（' + roi + '），最长拿住 ' + result.longest + ' 板，称号「' + result.title + '」。' +
      result.story + '。' + source + ' · 模拟排队 · 不构成投资建议。');
    text('result-record', '历史最高 · —');
    persist(async () => {
      const stored = await PlatformAdapter.getStorageItem(recordKey, null);
      const record = Number(stored);
      const improved = stored === null || !Number.isFinite(record) || result.score > record;
      if (improved) await PlatformAdapter.setStorageItem(recordKey, result.score);
      if (round === completed) text('result-record', '历史最高 ' + points(improved ? result.score : record) + (improved ? ' · 新纪录' : ''));
    });
    inert(true);
    ui.settlement.hidden = false;
    ui.replay.focus({ preventScroll: true });
    if (frame.active - lastSound >= 8) AudioEngine.playFinish(result.score > 0);
  }

  function renderRound() {
    const frame = round.read();
    render(frame);
    playReceipts(frame);
    const second = Math.ceil((Engine.dayTicks - frame.tick) / 100);
    if (second !== clockSecond && second > 0 && second <= 3) AudioEngine.playCountdownTick(true, second);
    clockSecond = second;
    if (frame.closed) {
      activeMs = frame.active * 10;
      clockFrom = null;
      cancelAnimationFrame(animation);
    }
    if (frame.finished) showResult(frame);
  }

  function tick() {
    if (document.hidden || clockFrom === null) return;
    round.advance(visibleTime());
    renderRound();
    if (clockFrom !== null) animation = requestAnimationFrame(tick);
  }

  function start() {
    const replay = Boolean(round);
    cancelAnimationFrame(animation);
    const sample = fixed || picker.draw();
    if (!fixed) {
      const state = JSON.stringify(picker.state());
      persist(() => PlatformAdapter.setStorageItem(drawKey, state));
    }
    round = Engine.create(sample, Engine.batch);
    activeMs = 0;
    clockFrom = document.hidden ? null : performance.now();
    heard = 0;
    lastSound = -Infinity;
    clockSecond = 30;
    renderedDays = -1;
    resultShown = false;
    text('asset-name', sample.name);
    text('source', sample.id === Engine.practice.id ? '纯模拟练习局 · 虚构标的' : '纯模拟 · 虚构标的');
    ui.copy.disabled = false;
    ui.copy.classList.remove('copied');
    text('copy', '复制战绩文案');
    text('copy-status', '');
    ui['share-text'].removeAttribute('data-allow-select');
    trade.classList.remove('strike');
    ui['result-card'].scrollTop = 0;
    ui.settlement.hidden = true;
    inert(false);
    renderRound();
    if (replay) trade.focus({ preventScroll: true });
    if (!document.hidden) animation = requestAnimationFrame(tick);
  }

  function press(trusted, action = shown) {
    if (resultShown || document.hidden) return;
    if (trusted && AudioEngine.needsUnlock()) AudioEngine.unlock();
    const accepted = round.press(action, visibleTime());
    if (accepted) {
      trade.classList.remove('strike');
      void trade.offsetWidth;
      trade.classList.add('strike');
      if (typeof ui.quote.animate === 'function') {
        ui.quote.animate([{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], { duration: 220 });
      }
    }
    renderRound();
    if (accepted && action.id === 'next') {
      clockFrom = performance.now();
      animation = requestAnimationFrame(tick);
    }
  }

  const release = event => {
    if (event.isTrusted && !resultShown && AudioEngine.needsUnlock()) AudioEngine.unlock();
  };
  if ('PointerEvent' in window) {
    trade.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      press(event.isTrusted);
    });
    trade.addEventListener('pointerup', release);
  } else {
    trade.addEventListener('touchstart', event => {
      if (event.touches.length !== 1) return;
      event.preventDefault();
      press(event.isTrusted);
    }, { passive: false });
    trade.addEventListener('touchend', release);
  }

  trade.addEventListener('click', event => {
    // Physical pointer/touch activations were already handled on press.
    if ('PointerEvent' in window && (event.pointerType || event.detail > 0)) return;
    press(event.isTrusted);
  });

  document.addEventListener('keydown', event => {
    if (resultShown) return;
    const isButton = event.target instanceof HTMLButtonElement;
    if (event.key !== 'Enter' || event.target !== trade) {
      if (event.code !== 'Space' && event.key !== ' ' || (isButton && event.target !== trade)) return;
    }
    event.preventDefault();
    if (!event.repeat) press(event.isTrusted);
  });

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(animation);
    if (document.hidden) {
      // Preserve the most recently visible tick even if suspension delayed this event.
      activeMs = round.read().active * 10;
      clockFrom = null;
    } else if (!round.read().closed && !resultShown) {
      clockFrom = performance.now();
      animation = requestAnimationFrame(tick);
    }
  });
  window.addEventListener('resize', () => { if (clockFrom === null) render(round.read()); });

  ui.skip.addEventListener('click', event => {
    press(event.isTrusted, shownSkip);
    trade.focus({ preventScroll: true });
  });

  ui.mute.addEventListener('click', () => {
    const muted = AudioEngine.toggleMute();
    ui.mute.setAttribute('aria-pressed', String(muted));
    ui.mute.title = muted ? '取消静音' : '静音';
    ui.mute.setAttribute('aria-label', ui.mute.title);
    if (!muted) AudioEngine.unlock();
  });

  ui.copy.addEventListener('click', async () => {
    const copiedRound = round;
    ui.copy.disabled = true;
    let copied = false;
    try {
      copied = (await PlatformAdapter.copyText(ui['share-text'].textContent)).ok;
    } catch (error) {
      copied = false;
    }
    if (round !== copiedRound) return;
    ui.copy.disabled = false;
    const feedback = copied ? '已复制' : '复制失败，可长按上方文案复制';
    ui.copy.classList.toggle('copied', copied);
    if (!copied) ui['share-text'].setAttribute('data-allow-select', '');
    else ui['share-text'].removeAttribute('data-allow-select');
    text('copy', feedback);
    text('copy-status', feedback);
  });

  ui.replay.addEventListener('click', () => {
    AudioEngine.unlock();
    start();
  });

  window.LimitUpApp = { restart: start };
  if (fixed) {
    window.LimitUpApp.inspect = () => JSON.parse(JSON.stringify({
      batch: round.batch, id: round.sample.id, rules: Engine.rules, receipts: round.receipts, inputs: round.inputs
    }));
  }
  start();
})();
