(() => {
  'use strict';

  const { ViewportGuard, AudioEngine, PlatformAdapter } = window.MiniGameShared;
  const Engine = window.LimitUpEngine;
  const { duration } = Engine;
  const byId = id => document.getElementById(id);
  const ui = {
    gameplay: byId('gameplay'), assetName: byId('asset-name'), assetCode: byId('asset-code'),
    phase: byId('phase'), clockBox: byId('clock-box'), clock: byId('clock'), mute: byId('mute'),
    quote: byId('quote'), change: byId('change'), price: byId('price'), score: byId('score'),
    positionValue: byId('position-value'), chart: byId('chart'), trades: byId('trades'),
    streak: byId('streak'), best: byId('best'), trade: byId('trade'), tradeLabel: byId('trade-label'),
    tradeDetail: byId('trade-detail'), settlement: byId('settlement'), resultMatch: byId('result-match'),
    resultTitle: byId('result-title'), resultTaunt: byId('result-taunt'), resultScore: byId('result-score'),
    resultReturn: byId('result-return'), resultRecord: byId('result-record'), resultRoi: byId('result-roi'),
    resultBoards: byId('result-boards'), resultWin: byId('result-win'), resultBest: byId('result-best'),
    resultTrades: byId('result-trades'), resultStreak: byId('result-streak'), autoClose: byId('auto-close'),
    autoScore: byId('auto-score'), shareText: byId('share-text'), copy: byId('copy'),
    copyStatus: byId('copy-status'), replay: byId('replay'),
  };

  ViewportGuard.install();
  const chart = window.LimitUpChart.create(byId('canvas'));
  const recordKey = 'limit-up-speed:high-score';
  let round;
  let state;
  let animation;
  let recordUpdate = Promise.resolve();
  let handledPointerTrade = false;

  const signed = number => (number > 0 ? '+' : '') + number;
  const tone = number => number > 0 ? 'up' : number < 0 ? 'down' : 'flat';
  const pointsBetween = (buy, sell) => Math.round((sell - buy) * 100);

  function text(node, value) {
    const string = String(value);
    if (node.textContent !== string) node.textContent = string;
  }

  function color(node, value) {
    if (node.dataset.tone !== value) node.dataset.tone = value;
  }

  function setGameplayInert(value) {
    if ('inert' in ui.gameplay) ui.gameplay.inert = value;
    if (value) {
      ui.gameplay.setAttribute('aria-hidden', 'true');
    } else {
      ui.gameplay.removeAttribute('aria-hidden');
    }
  }

  function setAllowSelect(node, allow) {
    if (allow) {
      node.setAttribute('data-allow-select', '');
    } else {
      node.removeAttribute('data-allow-select');
    }
  }

  function renderTrade() {
    const { holding, score, trades, best, streak } = state;
    ui.trade.dataset.side = holding ? 'sell' : 'buy';
    text(ui.tradeLabel, holding ? '卖出' : '买入');
    text(ui.score, signed(score));
    color(ui.score, tone(score));
    text(ui.trades, trades);
    text(ui.streak, streak);
    text(ui.best, best === null ? '--' : signed(best));
    color(ui.best, tone(best));
    ui.positionValue.classList.toggle('is-empty', !holding);
  }

  function render(frame) {
    const holding = state.holding;
    const ticks = Math.ceil((duration - frame.time) * 10);
    const wholeSeconds = Math.ceil(ticks / 10);
    const isOpening = frame.time < 3.0;
    const isSprint = ticks > 0 && ticks <= 30;
    const frameTone = frame.isLimitUp ? 'limit' : tone(frame.pct);
    text(ui.clock, (ticks / 10).toFixed(1));
    ui.clockBox.classList.toggle('urgent', ticks > 0 && ticks <= 50);
    ui.clockBox.classList.toggle('sprint', isSprint);
    ui.trade.classList.toggle('sprint', isSprint);
    text(ui.phase, isSprint ? '最后' + wholeSeconds + '秒 狂点' : frame.phaseLabel);
    color(ui.phase, isSprint ? 'limit' : frame.isNearLimitUp ? 'limit' : frameTone);
    color(ui.quote, frameTone);
    text(ui.change, (frame.pct >= 0 ? '+' : '') + frame.pct.toFixed(2));
    text(ui.price, frame.price.toFixed(2));
    if (holding) {
      const floating = pointsBetween(holding.pct, frame.pct);
      text(ui.positionValue, signed(floating));
      color(ui.positionValue, tone(floating));
      text(ui.tradeDetail, isSprint ? '最后' + wholeSeconds + '秒 浮盈亏 ' + signed(floating) : '本笔浮盈亏 ' + signed(floating));
    } else {
      text(ui.positionValue, '空仓');
      color(ui.positionValue, 'flat');
      text(ui.tradeDetail, isSprint ? '最后' + wholeSeconds + '秒 快抢筹!' : isOpening ? '开局暴冲 快上车' : '建立模拟持仓');
    }

    if (frame.pct > state.peakPct) state.peakPct = frame.pct;

    // Guaranteed opening surge positive feedback within first 3 seconds.
    if (!state.openingTriggered && frame.time <= 3.0 && (frame.pct >= 2.8 || frame.time >= 2.2)) {
      state.openingTriggered = true;
      chart.reward([{ text: '开局暴涨! 冲!', color: '#FFCB6B' }], frame);
      chart.flash('surge', frame.time);
      chart.burst(frame, 'surge');
      chart.banner('开局起飞', '#FF7E5F', frame.time, 1.15);
      AudioEngine.playSurge();
      AudioEngine.vibrate([14, 24, 18]);
    }

    // Dramatic crash scare around ~10 seconds (7.5s - 13.5s).
    if (!state.crashTriggered && frame.time >= 7.5 && frame.time <= 13.5 &&
        (frame.pct <= -3.2 || state.peakPct - frame.pct >= 8.5)) {
      state.crashTriggered = true;
      state.crashFlashUntil = frame.time + 0.9;
      chart.reward([{ text: '暴跌惊吓! 核按钮!', color: '#69F9A8' }], frame);
      chart.flash('crash', frame.time);
      chart.burst(frame, 'crash');
      chart.shake(5.5, frame.time);
      chart.banner('核按钮跳水', '#00E676', frame.time, 1.35);
      AudioEngine.playCrash();
      AudioEngine.vibrate([38, 28, 48]);
    }

    if (frame.isLimitUp && !state.sealed) {
      state.currentBoardClaimed = false;
      if (state.holding) {
        state.currentBoardClaimed = true;
        state.boards += 1;
      }
      chart.reward([{ text: '涨停封板!', color: '#FFD174' }], frame);
      chart.flash('limit', frame.time);
      chart.burst(frame, 'limit');
      chart.shake(3.2, frame.time);
      AudioEngine.playLimitUp();
      AudioEngine.vibrate([24, 28, 42, 24, 30]);
    } else if (!frame.isLimitUp && state.sealed) {
      state.breakFlashUntil = frame.time + 0.85;
      chart.reward([{ text: '炸板! 快跑!', color: '#FF6576' }], frame);
      chart.flash('break', frame.time);
      chart.burst(frame, 'break');
      chart.shake(6.2, frame.time);
      chart.banner('炸板核弹', '#FF4569', frame.time, 1.3);
      AudioEngine.playBreakLimit();
      AudioEngine.vibrate([48, 22, 60]);
    }

    if (wholeSeconds <= 5 && wholeSeconds > 0 && wholeSeconds !== state.wholeSeconds) {
      AudioEngine.playCountdownTick(wholeSeconds <= 3, wholeSeconds);
      if (wholeSeconds <= 3) {
        chart.banner('最后 ' + wholeSeconds + ' 秒!', '#FFD174', frame.time, 0.82);
        AudioEngine.vibrate(12);
      }
    }
    state.sealed = frame.isLimitUp;
    state.wholeSeconds = wholeSeconds;
    ui.chart.classList.toggle('is-opening', isOpening && !frame.isLimitUp);
    ui.chart.classList.toggle('is-sealed', frame.isLimitUp);
    ui.chart.classList.toggle('is-crash', frame.time < state.crashFlashUntil);
    ui.chart.classList.toggle('is-break', frame.time < state.breakFlashUntil);
    chart.draw(frame, round, holding);
  }

  function closePosition(frame) {
    const base = pointsBetween(state.holding.pct, frame.pct);
    const win = base > 0;
    const limitBonus = win && frame.pct >= 9.99 ? 200 : 0;
    if (limitBonus && !state.currentBoardClaimed) {
      state.currentBoardClaimed = true;
      state.boards += 1;
    }
    state.streak = win ? state.streak + 1 : 0;
    const streakBonus = win ? 30 * Math.max(0, state.streak - 1) : 0;
    const gain = base + limitBonus + streakBonus;
    state.score += gain;
    state.trades += 1;
    state.wins += Number(win);
    state.best = state.best === null ? gain : Math.max(state.best, gain);
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.holding = null;

    chart.mark('sell', frame);
    const feedback = gain > 0 ? 'profit' : gain < 0 ? 'loss' : 'buy';
    const type = limitBonus ? 'limit' : feedback;
    const entries = [{ text: signed(base), color: win ? '#FF8F9C' : base < 0 ? '#69F9A8' : '#C9CFDF' }];
    if (limitBonus) entries.push({ text: '封板 +200!', color: '#FFD174' });
    if (streakBonus) entries.push({ text: '连胜 +' + streakBonus, color: '#FFDFA7' });
    if (state.tapCombo >= 2) entries.push({ text: '连击 x' + state.tapCombo, color: '#FFE8A9' });
    chart.reward(entries, frame);
    chart.flash(type, frame.time);
    if (win) chart.burst(frame, type);
    return { gain, type };
  }

  function playSale({ type, gain }) {
    const pitchStep = Math.max(state.streak, state.tapCombo - 1);
    if (type === 'limit') {
      AudioEngine.playLimitUp();
      AudioEngine.vibrate([22, 30, 42]);
    } else if (type === 'profit') {
      AudioEngine.playProfit(gain / 700, pitchStep);
      AudioEngine.vibrate([16, 19, 24]);
    } else if (type === 'loss') {
      AudioEngine.playLoss();
      AudioEngine.vibrate(28);
    } else {
      AudioEngine.playBuy(pitchStep);
      AudioEngine.vibrate(12);
    }
  }

  function trade(trustedGesture) {
    if (state.finished) return;
    const frame = round.advance((performance.now() - state.started) / 1000);
    if (frame.time >= duration) {
      finish(frame);
      return;
    }

    if (frame.time - state.lastTradeTime <= 2.5) {
      state.tapCombo += 1;
    } else {
      state.tapCombo = 1;
    }
    state.lastTradeTime = frame.time;

    if (trustedGesture && AudioEngine.needsUnlock()) AudioEngine.unlock();
    if (state.holding) {
      playSale(closePosition(frame));
    } else {
      state.holding = { pct: frame.pct, price: frame.price };
      chart.mark('buy', frame);
      if (state.tapCombo >= 2) {
        chart.reward([{ text: '连击 x' + state.tapCombo, color: '#81F2E2' }], frame);
      }
      chart.flash('buy', frame.time);
      AudioEngine.playBuy(state.tapCombo - 1);
      AudioEngine.vibrate(Math.min(26, 12 + state.tapCombo * 2));
    }

    renderTrade();
    ui.trade.classList.remove('strike');
    void ui.trade.offsetWidth;
    ui.trade.classList.add('strike');
    if (typeof ui.quote.animate === 'function') {
      ui.quote.animate([{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], { duration: 220 });
    }
    render(frame);
  }

  function titleFor({ trades, score }) {
    if (trades === 0) return '佛系空仓观望侠';
    if (score >= 1300) return '涨停敢死队队长';
    if (score >= 850) return '顶级游资大佬';
    if (score >= 480) return '打板小游资';
    if (score >= 180) return '追高吃肉选手';
    if (score > 0) return '喝汤小韭菜';
    if (score >= -280) return '绿光韭菜苗';
    if (score >= -650) return '反指老韭菜';
    return '天台见兄弟';
  }

  function tauntFor({ trades, score }) {
    if (trades === 0) return '空仓躲过一劫，你敢点一下吗？';
    if (score >= 850) return '这手速游资看了都发抖，你敢晒你的吗？';
    if (score >= 480) return '差点连板起飞，你敢晒你的吗？';
    if (score >= 180) return '刚吃口大肉就飘了？你敢晒你的吗？';
    if (score > 0) return '勉强喝口热汤没被割，你敢晒你的吗？';
    if (score >= -280) return '我先去角落冷静一下，你敢晒你的吗？';
    return '天台风有点大，有比我更惨的吗？你敢晒你的吗？';
  }

  function updateRecord(score) {
    const finishedRound = round;
    text(ui.resultRecord, '历史最高 · 读取中');
    recordUpdate = recordUpdate.then(async () => {
      const stored = await PlatformAdapter.getStorageItem(recordKey, null);
      const record = Number(stored);
      const isRecord = stored === null || !Number.isFinite(record) || score > record;
      if (round === finishedRound) {
        text(ui.resultRecord, '历史最高 ' + signed(isRecord ? score : record) + (isRecord ? ' · 新纪录' : ''));
      }
      if (isRecord) await PlatformAdapter.setStorageItem(recordKey, score);
    });
  }

  function finish(frame) {
    state.finished = true;
    cancelAnimationFrame(animation);
    const automatic = state.holding ? closePosition(frame) : null;
    renderTrade();
    render(frame);

    const { score, trades, wins, best, bestStreak, boards } = state;
    const title = titleFor(state);
    const taunt = tauntFor(state);
    const { name, code } = round.asset;
    const capital = 10000 + score;
    const roiText = (score > 0 ? '+' : '') + (score / 100).toFixed(2) + '%';
    const boardText = boards + '板';
    text(ui.resultMatch, name + ' ' + code + ' · ' + round.scriptName);
    text(ui.resultTitle, title);
    text(ui.resultTaunt, taunt);
    text(ui.resultScore, signed(score));
    color(ui.resultScore, tone(score));
    text(ui.resultReturn, '模拟1万 → ' + capital + '（' + roiText + '）');
    color(ui.resultReturn, tone(score));
    updateRecord(score);
    text(ui.resultRoi, roiText);
    color(ui.resultRoi, tone(score));
    text(ui.resultBoards, boardText);
    color(ui.resultBoards, boards > 0 ? 'limit' : 'flat');
    text(ui.resultWin, trades ? Math.round(wins / trades * 100) + '%' : '--');
    text(ui.resultBest, best === null ? '--' : signed(best));
    color(ui.resultBest, tone(best));
    text(ui.resultTrades, trades);
    text(ui.resultStreak, bestStreak);
    ui.autoClose.hidden = !automatic;
    if (automatic) text(ui.autoScore, signed(automatic.gain));
    text(ui.shareText, '我在虚构标的「' + name + '」30秒打出 ' + signed(score) + ' 模拟积分（' + roiText + '，' + boardText + '），喜提「' + title + '」！' + taunt + '（虚拟模拟·不构成投资建议）');
    setGameplayInert(true);
    ui.settlement.hidden = false;
    ui.replay.focus({ preventScroll: true });
    AudioEngine.playFinish(score > 0);
  }

  function tick(now) {
    const frame = round.advance((now - state.started) / 1000);
    if (frame.time >= duration) {
      finish(frame);
      return;
    }
    render(frame);
    animation = requestAnimationFrame(tick);
  }

  function start() {
    const replaying = Boolean(round);
    cancelAnimationFrame(animation);
    round = Engine.create(round);
    state = { started: performance.now(), holding: null, score: 0, trades: 0, wins: 0,
      streak: 0, bestStreak: 0, boards: 0, currentBoardClaimed: false, tapCombo: 0,
      lastTradeTime: -10, peakPct: 0, openingTriggered: false, crashTriggered: false,
      crashFlashUntil: 0, breakFlashUntil: 0, best: null, sealed: false,
      wholeSeconds: duration, finished: false };
    handledPointerTrade = false;
    text(ui.assetName, round.asset.name);
    text(ui.assetCode, round.asset.code);
    ui.copy.disabled = false;
    ui.copy.classList.remove('copied');
    text(ui.copy, '复制战绩文案');
    text(ui.copyStatus, '');
    ui.shareText.removeAttribute('data-allow-select');
    ui.trade.classList.remove('strike', 'sprint');
    ui.clockBox.classList.remove('urgent', 'sprint');
    ui.chart.classList.remove('is-opening', 'is-sealed', 'is-crash', 'is-break');
    ui.settlement.hidden = true;
    setGameplayInert(false);
    chart.reset();
    renderTrade();
    render(round.advance(0));
    if (replaying) ui.trade.focus({ preventScroll: true });
    animation = requestAnimationFrame(tick);
  }

  ui.trade.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    handledPointerTrade = true;
    trade(event.isTrusted);
  });

  ui.trade.addEventListener('pointerup', event => {
    // Touch activation can arrive on release. The trade itself has already executed.
    if (event.isTrusted && event.isPrimary && event.pointerType !== 'mouse' && handledPointerTrade &&
        !state.finished && AudioEngine.needsUnlock()) AudioEngine.unlock();
  });

  ui.trade.addEventListener('pointercancel', event => {
    if (event.isPrimary) handledPointerTrade = false;
  });

  ui.trade.addEventListener('click', event => {
    const pointerClick = event.isTrusted && (event.pointerType || event.detail > 0);
    if (pointerClick && handledPointerTrade) {
      handledPointerTrade = false;
      return;
    }
    trade(event.isTrusted);
  });

  document.addEventListener('keydown', event => {
    if (state.finished) return;
    const isTradeKey = event.code === 'Space' && (!(event.target instanceof HTMLButtonElement) || event.target === ui.trade);
    if (!isTradeKey && !(event.key === 'Enter' && event.target === ui.trade)) return;
    event.preventDefault();
    if (!event.repeat) trade(event.isTrusted);
  });

  ui.mute.addEventListener('click', () => {
    const muted = AudioEngine.toggleMute();
    ui.mute.setAttribute('aria-pressed', String(muted));
    ui.mute.title = muted ? '取消静音' : '静音';
    ui.mute.setAttribute('aria-label', ui.mute.title);
    if (!muted) AudioEngine.unlock();
  });

  ui.copy.addEventListener('click', async () => {
    const finishedRound = round;
    ui.copy.disabled = true;
    let copied = false;
    try {
      copied = (await PlatformAdapter.copyText(ui.shareText.textContent)).ok;
    } catch (error) {
      console.warn('[LimitUpApp] copy-share-text', { name: error && error.name });
    } finally {
      if (round === finishedRound) ui.copy.disabled = false;
    }
    if (round !== finishedRound) return;
    const feedback = copied ? '已复制' : '复制失败，可长按上方文案复制';
    ui.copy.classList.toggle('copied', copied);
    setAllowSelect(ui.shareText, !copied);
    text(ui.copy, feedback);
    text(ui.copyStatus, feedback);
  });

  ui.replay.addEventListener('click', () => {
    AudioEngine.unlock();
    start();
  });

  window.LimitUpApp = { restart: start };
  start();
})();
