(function () {
  'use strict';

  var shared = window.MiniGameShared || {};
  var ViewportGuard = shared.ViewportGuard;
  var AudioEngine = shared.AudioEngine;
  var PlatformAdapter = shared.PlatformAdapter;
  var data = window.ChoiceTest.DATA;
  var Engine = window.ChoiceTest.Engine;
  var createFxRenderer = window.ChoiceTest.createFxRenderer;

  var MUTE_KEY = 'choice_test_muted_v1';
  var ADVANCE_DELAY_MS = 190;

  var AXIS_MAP = {};
  var axisIndex;
  for (axisIndex = 0; axisIndex < data.AXES.length; axisIndex += 1) {
    AXIS_MAP[data.AXES[axisIndex].id] = data.AXES[axisIndex];
  }

  var EMBLEMS = {
    bolt: '<svg viewBox="0 0 36 36" fill="none"><path d="M21 3L8 20h9l-2 13 13-17h-9l2-13z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    moon: '<svg viewBox="0 0 36 36" fill="none"><path d="M24.5 23.5A10.5 10.5 0 0 1 12.5 11.5c0-2 .6-3.9 1.6-5.5A12 12 0 1 0 30 21.9c-1.6 1-3.5 1.6-5.5 1.6z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    crown: '<svg viewBox="0 0 36 36" fill="none"><path d="M5 26l2-14 7 6 4-9 4 9 7-6 2 14H5z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/><rect x="6" y="26" width="24" height="4" rx="2" fill="#161321"/></svg>',
    diamond: '<svg viewBox="0 0 36 36" fill="none"><path d="M18 4l12 14-12 14L6 18 18 4z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/><circle cx="18" cy="18" r="4" fill="#161321"/></svg>',
    spark: '<svg viewBox="0 0 36 36" fill="none"><path d="M18 3l3.6 10.4L32 17l-10.4 3.6L18 31l-3.6-10.4L4 17l10.4-3.6L18 3z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/></svg>',
    wave: '<svg viewBox="0 0 36 36" fill="none"><path d="M5 20c3.5-5 6.5-5 10 0s6.5 5 10 0 4.5-3 6-1" stroke="#FFF8EE" stroke-width="4" stroke-linecap="round"/><path d="M5 12c3.5-5 6.5-5 10 0s6.5 5 10 0 4.5-3 6-1" stroke="#161321" stroke-width="3" stroke-linecap="round"/></svg>',
    shield: '<svg viewBox="0 0 36 36" fill="none"><path d="M18 4l11 4.5v9.2c0 6.7-4.7 11.4-11 14.3C11.7 29.1 7 24.4 7 17.7V8.5L18 4z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/><path d="M13 18l3.5 3.5L23.5 14" stroke="#161321" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    battery: '<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="10" width="21" height="16" rx="3" fill="#FFF8EE" stroke="#161321" stroke-width="2.5"/><rect x="27" y="15" width="3.5" height="6" rx="1" fill="#161321"/><rect x="9.5" y="13.5" width="6" height="9" rx="1.2" fill="#161321"/></svg>',
    scale: '<svg viewBox="0 0 36 36" fill="none"><path d="M18 7v22M11 29h14M7 13h22" stroke="#FFF8EE" stroke-width="3" stroke-linecap="round"/><circle cx="9" cy="18" r="4" fill="#FFF8EE" stroke="#161321" stroke-width="2"/><circle cx="27" cy="18" r="4" fill="#FFF8EE" stroke="#161321" stroke-width="2"/></svg>',
    cloud: '<svg viewBox="0 0 36 36" fill="none"><path d="M11 26h14a6 6 0 0 0 1-11.9A7.5 7.5 0 0 0 11.4 12 5.5 5.5 0 0 0 11 26z" fill="#FFF8EE" stroke="#161321" stroke-width="2.5" stroke-linejoin="round"/></svg>'
  };

  function el(id) {
    return document.getElementById(id);
  }

  var nodes = {
    canvas: el('fx-canvas'),
    quizView: el('quiz-view'),
    stepCounter: el('step-counter'),
    muteBtn: el('mute-btn'),
    progressFill: el('progress-fill'),
    progressTicks: el('progress-ticks'),
    deckArea: el('deck-area'),
    questionCard: el('question-card'),
    timerFill: el('timer-fill'),
    axisPill: el('axis-pill'),
    timerBadge: el('timer-badge'),
    qWatermark: el('q-watermark'),
    questionText: el('question-text'),
    stampLeft: el('stamp-left'),
    stampRight: el('stamp-right'),
    choiceLeft: el('choice-left'),
    choiceLeftText: el('choice-left-text'),
    choiceLeftSub: el('choice-left-sub'),
    choiceRight: el('choice-right'),
    choiceRightText: el('choice-right-text'),
    choiceRightSub: el('choice-right-sub'),
    resultView: el('result-view'),
    resultScroll: el('result-scroll'),
    shareCard: el('share-card'),
    rarityPill: el('rarity-pill'),
    resultEmblem: el('result-emblem'),
    resultKicker: el('result-kicker'),
    resultTitle: el('result-title'),
    resultTags: el('result-tags'),
    resultQuote: el('result-quote'),
    axisSummary: el('axis-summary'),
    answeredMeta: el('answered-meta'),
    copyBtn: el('copy-btn'),
    copyStatus: el('copy-status'),
    replayBtn: el('replay-btn')
  };

  var fx = createFxRenderer(nodes.canvas);
  var session = null;
  var currentResult = null;
  var advanceTimer = 0;
  var countdownRaf = 0;
  var questionStartTime = 0;
  var lastWholeSec = data.QUESTION_SECONDS;
  var copyResetTimer = 0;

  var drag = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    dx: 0,
    lastTrailX: 0,
    lastTrailY: 0
  };

  function pad2(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function unlockAudio() {
    if (AudioEngine && typeof AudioEngine.unlock === 'function') {
      AudioEngine.unlock();
    }
  }

  function playSfx(kind) {
    if (!AudioEngine) {
      return;
    }
    if (kind === 'left' && AudioEngine.playBuy) {
      AudioEngine.playBuy();
    } else if (kind === 'right' && AudioEngine.playProfit) {
      AudioEngine.playProfit(0.35);
    } else if (kind === 'tick' && AudioEngine.playCountdownTick) {
      AudioEngine.playCountdownTick(true);
    } else if (kind === 'timeout' && AudioEngine.playLoss) {
      AudioEngine.playLoss();
    } else if (kind === 'finish' && AudioEngine.playFinish) {
      AudioEngine.playFinish(true);
    }
  }

  function vibrate(pattern) {
    if (AudioEngine && typeof AudioEngine.vibrate === 'function') {
      AudioEngine.vibrate(pattern);
    }
  }

  function readMutedPreference() {
    if (!PlatformAdapter || typeof PlatformAdapter.getStorageItem !== 'function') {
      return false;
    }
    var raw = PlatformAdapter.getStorageItem(MUTE_KEY, '0');
    if (raw && typeof raw.then === 'function') {
      raw.then(function (val) {
        applyMuted(val === '1' || val === true);
      }, function () {});
      return false;
    }
    return raw === '1' || raw === true;
  }

  function saveMutedPreference(muted) {
    if (PlatformAdapter && typeof PlatformAdapter.setStorageItem === 'function') {
      PlatformAdapter.setStorageItem(MUTE_KEY, muted ? '1' : '0');
    }
  }

  function applyMuted(muted) {
    if (AudioEngine && typeof AudioEngine.setMuted === 'function') {
      AudioEngine.setMuted(muted);
    }
    nodes.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    nodes.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    nodes.muteBtn.setAttribute('title', muted ? '取消静音' : '静音');
  }

  function renderProgress() {
    var total = session.deck.length;
    var currentIdx = Math.min(session.index, total - 1);
    var shownStep = session.finished ? total : currentIdx + 1;
    nodes.stepCounter.textContent = pad2(shownStep) + ' / ' + pad2(total);

    var pct = session.finished ? 100 : Math.max(4, Math.round((shownStep / total) * 100));
    nodes.progressFill.style.width = pct + '%';

    var ticksHtml = '';
    var i;
    for (i = 0; i < total; i += 1) {
      var cls = 'progress-dot';
      if (i < session.answers.length) {
        cls += session.answers[i].timeout ? ' is-skip' : ' is-done';
      } else if (i === session.index && !session.finished) {
        cls += ' is-active';
      }
      ticksHtml += '<span class="' + cls + '"></span>';
    }
    nodes.progressTicks.innerHTML = ticksHtml;
  }

  function stopCountdown() {
    if (countdownRaf) {
      window.cancelAnimationFrame(countdownRaf);
      countdownRaf = 0;
    }
  }

  function startCountdown() {
    stopCountdown();
    var totalSeconds = Math.max(1, Number(data.QUESTION_SECONDS) || 15);
    var readingSeconds = Math.max(0, Number(data.READING_SECONDS) || 0);
    var inReading = readingSeconds > 0;
    questionStartTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    lastWholeSec = totalSeconds;
    nodes.timerFill.style.transform = 'scaleX(1)';
    nodes.timerFill.className = inReading ? 'timer-fill is-reading' : 'timer-fill';
    nodes.timerBadge.textContent = inReading ? '阅读中' : totalSeconds + 's';
    nodes.timerBadge.className = inReading ? 'timer-badge is-reading' : 'timer-badge';

    function step(now) {
      countdownRaf = 0;
      if (!session || session.finished || session.locked) {
        return;
      }
      var currentTime = typeof now === 'number' ? now : Date.now();
      var elapsedSec = (currentTime - questionStartTime) / 1000;

      if (elapsedSec < readingSeconds) {
        countdownRaf = window.requestAnimationFrame(step);
        return;
      }

      var countdownElapsed = elapsedSec - readingSeconds;
      var remain = Math.max(0, totalSeconds - countdownElapsed);
      var ratio = remain / totalSeconds;
      nodes.timerFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';

      var whole = Math.ceil(remain);
      var changed = false;
      if (inReading) {
        inReading = false;
        lastWholeSec = whole;
        changed = true;
        nodes.timerFill.className = 'timer-fill';
        nodes.timerBadge.textContent = whole + 's';
        nodes.timerBadge.className = 'timer-badge';
      } else if (whole !== lastWholeSec && whole >= 0) {
        lastWholeSec = whole;
        changed = true;
        nodes.timerBadge.textContent = whole + 's';
      }

      if (changed && whole <= 2 && whole > 0) {
        nodes.timerFill.className = 'timer-fill is-urgent';
        nodes.timerBadge.className = 'timer-badge is-urgent';
        playSfx('tick');
      }

      if (remain <= 0) {
        handleTimeout();
        return;
      }
      countdownRaf = window.requestAnimationFrame(step);
    }

    countdownRaf = window.requestAnimationFrame(step);
  }

  function resetCardVisual() {
    nodes.questionCard.style.transform = '';
    nodes.questionCard.style.opacity = '';
    nodes.stampLeft.style.opacity = '0';
    nodes.stampRight.style.opacity = '0';
    nodes.questionCard.className = 'question-card';
  }

  function renderQuestion() {
    var q = Engine.currentQuestion(session);
    if (!q) {
      showResult();
      return;
    }

    resetCardVisual();
    var axisMeta = AXIS_MAP[q.axis];
    nodes.axisPill.textContent = axisMeta ? axisMeta.label : '人格速测';
    nodes.qWatermark.textContent = pad2(session.index + 1);
    nodes.questionText.textContent = q.prompt;

    nodes.choiceLeftText.textContent = q.choices[0].text;
    nodes.choiceLeftSub.textContent = q.choices[0].sub || '';
    nodes.choiceRightText.textContent = q.choices[1].text;
    nodes.choiceRightSub.textContent = q.choices[1].sub || '';

    nodes.stampLeft.textContent = q.choices[0].text;
    nodes.stampRight.textContent = q.choices[1].text;

    renderProgress();

    // 轻量入场动画
    nodes.questionCard.className = 'question-card is-entering';
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (!session.locked) {
          nodes.questionCard.className = 'question-card';
        }
      });
    });

    startCountdown();
  }

  function emitCardBurst(direction, color) {
    var cardRect = nodes.questionCard.getBoundingClientRect();
    var stageRect = nodes.canvas.getBoundingClientRect();
    var cx = cardRect.left - stageRect.left + cardRect.width * (direction < 0 ? 0.25 : 0.75);
    var cy = cardRect.top - stageRect.top + cardRect.height * 0.5;
    fx.burst(cx, cy, color, direction);
  }

  function scheduleNext(finished) {
    if (advanceTimer) {
      window.clearTimeout(advanceTimer);
    }
    advanceTimer = window.setTimeout(function () {
      advanceTimer = 0;
      if (finished) {
        showResult();
      } else {
        Engine.unlockNext(session);
        renderQuestion();
      }
    }, ADVANCE_DELAY_MS);
  }

  function handleChoose(choiceIndex) {
    unlockAudio();
    if (!session || session.finished || session.locked) {
      return;
    }
    var outcome = Engine.submitAnswer(session, choiceIndex);
    if (!outcome.accepted) {
      return;
    }
    stopCountdown();
    drag.active = false;

    var isLeft = choiceIndex === 0;
    var btn = isLeft ? nodes.choiceLeft : nodes.choiceRight;
    btn.className = isLeft ? 'choice-btn choice-left is-pressed' : 'choice-btn choice-right is-pressed';
    window.setTimeout(function () {
      btn.className = isLeft ? 'choice-btn choice-left' : 'choice-btn choice-right';
    }, 150);

    nodes.questionCard.style.transform = '';
    nodes.questionCard.style.opacity = '';
    nodes.stampLeft.style.opacity = isLeft ? '1' : '0';
    nodes.stampRight.style.opacity = isLeft ? '0' : '1';
    nodes.questionCard.className = isLeft ? 'question-card is-exit-left' : 'question-card is-exit-right';

    emitCardBurst(isLeft ? -1 : 1, isLeft ? '#FF5C35' : '#00C2A8');
    playSfx(isLeft ? 'left' : 'right');
    vibrate(18);
    renderProgress();
    scheduleNext(outcome.finished);
  }

  function handleTimeout() {
    if (!session || session.finished || session.locked) {
      return;
    }
    var outcome = Engine.skipTimeout(session);
    if (!outcome.accepted) {
      return;
    }
    stopCountdown();
    drag.active = false;
    nodes.questionCard.style.transform = '';
    nodes.questionCard.style.opacity = '';
    nodes.questionCard.className = 'question-card is-exit-timeout';
    playSfx('timeout');
    renderProgress();
    scheduleNext(outcome.finished);
  }

  function renderAxisSummary(axes) {
    var html = '';
    var i;
    var st;
    for (i = 0; i < axes.length; i += 1) {
      st = axes[i];
      var pct = st.missing ? 50 : Math.round(((st.value + 1) / 2) * 100);
      var fillLeft = Math.min(50, pct);
      var fillWidth = (st.missing || st.tied || pct === 50) ? 0 : Math.max(4, Math.abs(pct - 50));
      var rightSide = st.direction === '+';
      var statusText = st.missing ? '待探索' : (st.tied ? '端平' : (rightSide ? st.posLabel : st.negLabel));
      html += '<div class="axis-row">' +
        '<div class="axis-row-labels">' +
        '<span>' + st.negLabel + '</span>' +
        '<span class="axis-row-name">' + st.label + ' · ' + statusText + '</span>' +
        '<span>' + st.posLabel + '</span>' +
        '</div>' +
        '<div class="axis-bar-track">' +
        '<span class="axis-bar-mid"></span>' +
        (fillWidth > 0 ? '<span class="axis-bar-fill" style="left:' + fillLeft + '%;width:' + fillWidth + '%;background:' + st.color + ';"></span>' : '') +
        '<span class="axis-bar-dot" style="left:' + pct + '%;"></span>' +
        '</div>' +
        '</div>';
    }
    nodes.axisSummary.innerHTML = html;
  }

  function showResult() {
    stopCountdown();
    currentResult = Engine.computeResult(session);
    var arch = currentResult.archetype;

    nodes.shareCard.style.setProperty('--card-accent', arch.accent);
    nodes.shareCard.setAttribute('data-theme', arch.theme);
    nodes.rarityPill.textContent = '稀有度 ' + arch.rarity;
    nodes.resultEmblem.innerHTML = EMBLEMS[arch.symbol] || EMBLEMS.bolt;
    nodes.resultKicker.textContent = arch.kicker;
    nodes.resultTitle.textContent = arch.title;
    nodes.resultQuote.textContent = '“' + arch.quote + '”';

    var tagsHtml = '';
    var i;
    for (i = 0; i < arch.tags.length; i += 1) {
      tagsHtml += '<span class="tag-chip' + (i === 0 ? ' tag-chip-primary' : '') + '">#' + arch.tags[i] + '</span>';
    }
    nodes.resultTags.innerHTML = tagsHtml;

    renderAxisSummary(currentResult.axes);
    nodes.answeredMeta.textContent = '已作答 ' + currentResult.answeredCount + ' / ' + currentResult.totalCount + ' 题';

    nodes.copyBtn.textContent = '复制晒卡文案';
    nodes.copyStatus.textContent = '';

    nodes.quizView.hidden = true;
    nodes.resultView.hidden = false;
    nodes.resultScroll.scrollTop = 0;

    fx.confetti(arch.accent, arch.secondary);
    playSfx('finish');
    vibrate([22, 40, 32]);
  }

  function startNewRound() {
    unlockAudio();
    if (advanceTimer) {
      window.clearTimeout(advanceTimer);
      advanceTimer = 0;
    }
    stopCountdown();
    currentResult = null;
    session = Engine.createSession();
    nodes.resultView.hidden = true;
    nodes.quizView.hidden = false;
    renderQuestion();
  }

  function handleCopy() {
    unlockAudio();
    if (!currentResult || !PlatformAdapter || typeof PlatformAdapter.copyText !== 'function') {
      return;
    }
    if (copyResetTimer) {
      window.clearTimeout(copyResetTimer);
      copyResetTimer = 0;
    }
    Promise.resolve(PlatformAdapter.copyText(currentResult.shareText)).then(function (res) {
      var ok = res && res.ok;
      nodes.copyBtn.textContent = ok ? '已复制，快去晒' : '请长按截图分享';
      nodes.copyStatus.textContent = ok ? '已复制晒卡文案' : '复制不可用，请截图分享';
      copyResetTimer = window.setTimeout(function () {
        nodes.copyBtn.textContent = '复制晒卡文案';
      }, 2200);
    }, function () {
      nodes.copyBtn.textContent = '请长按截图分享';
    });
  }

  /* ==================== 滑卡交互（兼容 PointerEvent 与 Touch） ==================== */

  function onDragStart(clientX, clientY, pointerId) {
    if (!session || session.finished || session.locked) {
      return;
    }
    unlockAudio();
    drag.active = true;
    drag.pointerId = pointerId;
    drag.startX = clientX;
    drag.startY = clientY;
    drag.dx = 0;
    drag.lastTrailX = clientX;
    drag.lastTrailY = clientY;
    nodes.questionCard.className = 'question-card is-dragging';
  }

  function onDragMove(clientX, clientY) {
    if (!drag.active || !session || session.locked) {
      return;
    }
    drag.dx = clientX - drag.startX;
    var dy = Math.max(-28, Math.min(28, (clientY - drag.startY) * 0.16));
    var rot = Math.max(-14, Math.min(14, drag.dx * 0.05));
    nodes.questionCard.style.transform = 'translate3d(' + drag.dx + 'px,' + dy + 'px,0) rotate(' + rot + 'deg)';

    var threshold = Math.max(52, nodes.questionCard.offsetWidth * 0.25);
    var ratio = Math.min(1, Math.abs(drag.dx) / threshold);
    if (drag.dx < -10) {
      nodes.stampLeft.style.opacity = String(ratio);
      nodes.stampRight.style.opacity = '0';
    } else if (drag.dx > 10) {
      nodes.stampRight.style.opacity = String(ratio);
      nodes.stampLeft.style.opacity = '0';
    } else {
      nodes.stampLeft.style.opacity = '0';
      nodes.stampRight.style.opacity = '0';
    }

    var dist = Math.abs(clientX - drag.lastTrailX) + Math.abs(clientY - drag.lastTrailY);
    if (dist > 14) {
      var stageRect = nodes.canvas.getBoundingClientRect();
      fx.trail(
        clientX - stageRect.left,
        clientY - stageRect.top,
        drag.dx < 0 ? '#FF5C35' : '#00C2A8'
      );
      drag.lastTrailX = clientX;
      drag.lastTrailY = clientY;
    }
  }

  function onDragEnd() {
    if (!drag.active) {
      return;
    }
    var dx = drag.dx;
    drag.active = false;
    drag.pointerId = null;
    drag.dx = 0;

    var threshold = Math.max(52, nodes.questionCard.offsetWidth * 0.25);
    if (dx <= -threshold) {
      handleChoose(0);
    } else if (dx >= threshold) {
      handleChoose(1);
    } else {
      nodes.questionCard.className = 'question-card';
      nodes.questionCard.style.transform = '';
      nodes.stampLeft.style.opacity = '0';
      nodes.stampRight.style.opacity = '0';
    }
  }

  function bindSwipe() {
    var card = nodes.questionCard;
    if (window.PointerEvent) {
      card.addEventListener('pointerdown', function (e) {
        if (e.button && e.button !== 0) {
          return;
        }
        onDragStart(e.clientX, e.clientY, e.pointerId);
        if (typeof card.setPointerCapture === 'function') {
          try {
            card.setPointerCapture(e.pointerId);
          } catch (err) {
            // ignore capture errors on synthetic events
          }
        }
      });
      card.addEventListener('pointermove', function (e) {
        if (drag.active && e.pointerId === drag.pointerId) {
          onDragMove(e.clientX, e.clientY);
        }
      });
      card.addEventListener('pointerup', function (e) {
        if (drag.active && e.pointerId === drag.pointerId) {
          onDragEnd();
        }
      });
      card.addEventListener('pointercancel', function () {
        if (drag.active) {
          drag.dx = 0;
          onDragEnd();
        }
      });
    } else {
      card.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches.length === 1) {
          onDragStart(e.touches[0].clientX, e.touches[0].clientY, 'touch');
        }
      }, { passive: true });
      card.addEventListener('touchmove', function (e) {
        if (drag.active && e.touches && e.touches.length === 1) {
          e.preventDefault();
          onDragMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      }, { passive: false });
      card.addEventListener('touchend', function () {
        onDragEnd();
      });
      card.addEventListener('touchcancel', function () {
        drag.dx = 0;
        onDragEnd();
      });
    }
  }

  function bindEvents() {
    nodes.choiceLeft.addEventListener('click', function () {
      handleChoose(0);
    });
    nodes.choiceRight.addEventListener('click', function () {
      handleChoose(1);
    });
    nodes.muteBtn.addEventListener('click', function () {
      unlockAudio();
      var nextMuted = !(AudioEngine && AudioEngine.isMuted && AudioEngine.isMuted());
      applyMuted(nextMuted);
      saveMutedPreference(nextMuted);
    });
    nodes.copyBtn.addEventListener('click', handleCopy);
    nodes.replayBtn.addEventListener('click', startNewRound);

    document.addEventListener('keydown', function (e) {
      if (nodes.resultView.hidden) {
        if (e.key === 'ArrowLeft') {
          handleChoose(0);
        } else if (e.key === 'ArrowRight') {
          handleChoose(1);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        startNewRound();
      }
    });

    window.addEventListener('resize', function () {
      fx.resize();
    });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(function () {
        fx.resize();
      }, 120);
    });

    bindSwipe();
  }

  function init() {
    if (ViewportGuard && typeof ViewportGuard.install === 'function') {
      ViewportGuard.install();
    }
    applyMuted(readMutedPreference());
    bindEvents();
    startNewRound();
  }

  init();
})();
