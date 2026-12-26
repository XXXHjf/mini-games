(function () {
  'use strict';

  var STORAGE_KEY = 'decomp_squish_save_v1';
  var app = window.DecompApp;
  var shared = window.MiniGameShared || {};
  var Catalog = app.Catalog;
  var AudioSynth = app.AudioSynth;
  var Physics = app.Physics;
  var Renderer = app.Renderer;
  var Platform = shared.PlatformAdapter;
  var ViewportGuard = shared.ViewportGuard;

  function byId(id) {
    return document.getElementById(id);
  }

  var els = {
    canvasZone: byId('canvas-zone'),
    canvas: byId('squish-canvas'),
    itemName: byId('item-name'),
    itemRarity: byId('item-rarity'),
    itemMaterial: byId('item-material'),
    shellChip: byId('shell-chip'),
    shellStatus: byId('shell-status'),
    shellStatusText: byId('shell-status-text'),
    openCollection: byId('open-collection'),
    collectionCount: byId('collection-count'),
    collectionDot: byId('collection-dot'),
    muteBtn: byId('mute-btn'),
    statSquishes: byId('stat-squishes'),
    statStreak: byId('stat-streak'),
    streakPill: byId('streak-pill'),
    statShatters: byId('stat-shatters'),
    progressTitle: byId('progress-title'),
    progressPct: byId('progress-pct'),
    progressBarWrap: byId('progress-bar-wrap'),
    progressFill: byId('progress-fill'),
    touchHint: byId('touch-hint'),
    toastMsg: byId('toast-msg'),
    collectionModal: byId('collection-modal'),
    collectionSub: byId('collection-sub'),
    collectionGrid: byId('collection-grid'),
    closeCollection: byId('close-collection'),
    resetBtn: byId('reset-btn'),
    resetConfirmBtn: byId('reset-confirm-btn'),
    unlockModal: byId('unlock-modal'),
    shareCard: byId('share-card'),
    cardKicker: byId('card-kicker'),
    cardNo: byId('card-no'),
    cardGlow: byId('card-glow'),
    cardPortrait: byId('card-portrait'),
    cardRarityBadge: byId('card-rarity-badge'),
    cardMaterialBadge: byId('card-material-badge'),
    unlockName: byId('unlock-name'),
    cardQuote: byId('card-quote'),
    cardCollectTag: byId('card-collect-tag'),
    equipBtn: byId('equip-btn'),
    copyCardBtn: byId('copy-card-btn'),
    closeUnlockBtn: byId('close-unlock-btn')
  };

  function defaultSave() {
    return {
      unlocked: [Catalog.ITEMS[0].id],
      activeId: Catalog.ITEMS[0].id,
      progress: 0,
      squishes: 0,
      shatters: 0,
      bestStreak: 0,
      muted: false,
      seenNew: true
    };
  }

  function loadSave() {
    var fallback = defaultSave();
    if (!Platform || typeof Platform.getStorageItem !== 'function') {
      return fallback;
    }
    try {
      var raw = Platform.getStorageItem(STORAGE_KEY, '');
      if (!raw || typeof raw !== 'string') return fallback;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      var unlocked = Array.isArray(parsed.unlocked) ? parsed.unlocked.filter(function (id) {
        return typeof id === 'string';
      }) : [Catalog.ITEMS[0].id];
      if (unlocked.indexOf(Catalog.ITEMS[0].id) === -1) {
        unlocked.unshift(Catalog.ITEMS[0].id);
      }
      var activeId = typeof parsed.activeId === 'string' && unlocked.indexOf(parsed.activeId) !== -1
        ? parsed.activeId
        : unlocked[0];
      return {
        unlocked: unlocked,
        activeId: activeId,
        progress: typeof parsed.progress === 'number' && parsed.progress >= 0 ? Math.min(parsed.progress, 99) : 0,
        squishes: typeof parsed.squishes === 'number' && parsed.squishes >= 0 ? Math.floor(parsed.squishes) : 0,
        shatters: typeof parsed.shatters === 'number' && parsed.shatters >= 0 ? Math.floor(parsed.shatters) : 0,
        bestStreak: typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0 ? Math.floor(parsed.bestStreak) : 0,
        muted: Boolean(parsed.muted),
        seenNew: parsed.seenNew !== false
      };
    } catch (err) {
      return fallback;
    }
  }

  function persistSave() {
    if (!Platform || typeof Platform.setStorageItem !== 'function') return;
    try {
      Platform.setStorageItem(STORAGE_KEY, JSON.stringify(save));
    } catch (err) {
      // ignore storage errors
    }
  }

  var save = loadSave();
  var activeItem = Catalog.getItemById(save.activeId);
  var state = Physics.createState(activeItem);
  var ctx = els.canvas.getContext('2d');
  var viewW = 390;
  var viewH = 480;
  var lastTime = 0;
  var streak = 0;
  var lastSquishAt = 0;
  var kneadAccum = 0;
  var dragProgressAccum = 0;
  var hasInteracted = false;
  var toastTimer = null;
  var modalItem = null;
  var resetTimer = null;
  var thumbDotsCache = {};

  function showToast(text) {
    if (!els.toastMsg) return;
    els.toastMsg.textContent = text;
    els.toastMsg.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toastMsg.hidden = true;
    }, 1700);
  }

  function isModalOpen() {
    return !els.collectionModal.hidden || !els.unlockModal.hidden;
  }

  function getThumbDots(id) {
    if (!thumbDotsCache[id]) {
      thumbDotsCache[id] = Physics.createTextureDots(10);
    }
    return thumbDotsCache[id];
  }

  function updateMuteUI() {
    var muted = AudioSynth.isMuted();
    els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    els.muteBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    els.muteBtn.setAttribute('title', muted ? '取消静音' : '静音');
  }

  function updateShellStatus() {
    els.shellStatus.classList.remove('is-cracked', 'is-broken', 'is-bursting', 'is-coalescing');
    if (state.burstPhase === 'shattered') {
      els.shellStatus.hidden = false;
      els.shellStatus.classList.add('is-bursting');
      els.shellStatusText.textContent = '捏爆啦！碎块弹飞中';
      return;
    }
    if (state.burstPhase === 'coalescing') {
      els.shellStatus.hidden = false;
      els.shellStatus.classList.add('is-coalescing');
      els.shellStatusText.textContent = '果冻回凝中...';
      return;
    }
    if (!activeItem.hasShell) {
      if (state.burstStress >= 0.45) {
        els.shellStatus.hidden = false;
        els.shellStatus.classList.add('is-cracked');
        els.shellStatusText.textContent = '快要捏爆啦！';
      } else {
        els.shellStatus.hidden = true;
      }
      return;
    }
    els.shellStatus.hidden = false;
    if (state.shellState === 'broken') {
      if (state.burstStress >= 0.45) {
        els.shellStatus.classList.add('is-bursting');
        els.shellStatusText.textContent = '继续按！快捏爆啦';
      } else {
        els.shellStatus.classList.add('is-broken');
        els.shellStatusText.textContent = '脆壳已碎 · 可继续捏爆';
      }
    } else if (state.shellStage >= 2) {
      els.shellStatus.classList.add('is-cracked');
      els.shellStatusText.textContent = '快要碎啦！';
    } else if (state.shellStage === 1) {
      els.shellStatus.classList.add('is-cracked');
      els.shellStatusText.textContent = '已裂开纹路';
    } else {
      els.shellStatusText.textContent = activeItem.shellName + '完好';
    }
  }

  function updateHUD() {
    var rarity = Catalog.getRarityMeta(activeItem.rarity);
    els.itemName.textContent = activeItem.name;
    els.itemRarity.textContent = rarity.label + ' · ' + rarity.code;
    els.itemRarity.style.background = rarity.badgeBg;
    els.itemRarity.style.color = rarity.badgeColor;
    els.itemMaterial.textContent = activeItem.materialLabel;

    if (activeItem.hasShell) {
      els.shellChip.hidden = false;
      els.shellChip.textContent = activeItem.shellName + '可碎';
    } else {
      els.shellChip.hidden = true;
    }

    els.collectionCount.textContent = save.unlocked.length + '/' + Catalog.ITEMS.length;
    els.collectionDot.hidden = save.seenNew;
    els.statSquishes.textContent = String(save.squishes);
    els.statStreak.textContent = String(streak);
    els.statShatters.textContent = String(save.shatters);
    if (streak >= 3) {
      els.streakPill.classList.add('is-hot');
    } else {
      els.streakPill.classList.remove('is-hot');
    }

    var pct = Math.max(0, Math.min(100, Math.round(save.progress)));
    els.progressPct.textContent = pct + '%';
    els.progressFill.style.width = pct + '%';
    els.progressBarWrap.setAttribute('aria-valuenow', String(pct));
    if (save.unlocked.length >= Catalog.ITEMS.length) {
      els.progressTitle.textContent = '全图鉴已收集 · 继续充能爆星';
    } else {
      els.progressTitle.textContent = '捏满解锁新款（剩 ' + (Catalog.ITEMS.length - save.unlocked.length) + ' 款）';
    }

    updateShellStatus();
    updateMuteUI();
  }

  function resizeCanvas() {
    var rect = els.canvasZone.getBoundingClientRect();
    viewW = Math.max(240, Math.round(rect.width));
    viewH = Math.max(260, Math.round(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    els.canvas.width = Math.round(viewW * dpr);
    els.canvas.height = Math.round(viewH * dpr);
    els.canvas.style.width = viewW + 'px';
    els.canvas.style.height = viewH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Physics.setLayout(state, viewW, viewH);
  }

  function addProgress(amount) {
    save.progress += amount;
    if (save.progress >= 100) {
      save.progress = 0;
      triggerUnlockRoll();
    }
    updateHUD();
    persistSave();
  }

  function triggerUnlockRoll() {
    var newItem = Catalog.rollUnlock(save.unlocked);
    if (!newItem) {
      AudioSynth.playUnlock('legend');
      AudioSynth.vibrate([25, 30, 35]);
      Physics.spawnSparkles(state, state.centerX, state.centerY, 26, '#FFD97A');
      Physics.spawnPopup(state, state.centerX, state.centerY - 40, '星耀满贯!', '#5A2E7A');
      showToast('已收集全部 8 款，满能量星爆！');
      return;
    }

    save.unlocked.push(newItem.id);
    save.seenNew = false;
    persistSave();
    AudioSynth.playUnlock(newItem.rarity);
    AudioSynth.vibrate(newItem.rarity === 'legend' ? [30, 35, 45, 35, 60] : [25, 30, 40]);
    Physics.spawnSparkles(state, state.centerX, state.centerY, 24, Catalog.getRarityMeta(newItem.rarity).ringColor);
    openUnlockCard(newItem, true);
  }

  function openUnlockCard(item, isFresh) {
    modalItem = item;
    var rarity = Catalog.getRarityMeta(item.rarity);
    els.shareCard.style.background = rarity.cardBg;
    els.shareCard.style.borderColor = rarity.ringColor;
    if (rarity.darkCard) {
      els.shareCard.classList.add('is-dark');
    } else {
      els.shareCard.classList.remove('is-dark');
    }
    els.cardGlow.style.background = 'radial-gradient(circle, ' + rarity.glowColor + ' 0%, rgba(255,255,255,0) 72%)';
    els.cardKicker.textContent = isFresh ? (item.rarity === 'legend' ? '隐藏款降临!' : '解锁新款!') : '收藏展示卡';
    els.cardNo.textContent = 'No.' + item.no;
    els.cardRarityBadge.textContent = rarity.label + ' · ' + rarity.code;
    els.cardRarityBadge.style.background = rarity.badgeBg;
    els.cardRarityBadge.style.color = rarity.badgeColor;
    els.cardMaterialBadge.textContent = item.materialLabel;
    els.unlockName.textContent = item.name;
    els.cardQuote.textContent = '「' + item.quote + '」';
    els.cardCollectTag.textContent = '图鉴 ' + save.unlocked.length + '/' + Catalog.ITEMS.length;

    Renderer.drawThumbnail(els.cardPortrait, item, {
      size: 168,
      silhouette: false,
      dots: getThumbDots(item.id),
      time: 0
    });

    els.equipBtn.textContent = item.id === save.activeId ? '正在捏这一款' : '立即换上它捏';
    els.collectionModal.hidden = true;
    els.unlockModal.hidden = false;
    updateHUD();
  }

  function closeUnlockCard() {
    els.unlockModal.hidden = true;
    modalItem = null;
  }

  function equipItem(id) {
    if (save.unlocked.indexOf(id) === -1) return;
    save.activeId = id;
    activeItem = Catalog.getItemById(id);
    Physics.applyItem(state, activeItem);
    AudioSynth.playSwitch();
    AudioSynth.vibrate(14);
    persistSave();
    updateHUD();
  }

  function renderCollection() {
    els.collectionSub.textContent = '已收集 ' + save.unlocked.length + ' / ' + Catalog.ITEMS.length + ' 款 · 点击已解锁款直接切换';
    els.collectionGrid.innerHTML = '';

    for (var i = 0; i < Catalog.ITEMS.length; i += 1) {
      var item = Catalog.ITEMS[i];
      var unlocked = save.unlocked.indexOf(item.id) !== -1;
      var rarity = Catalog.getRarityMeta(item.rarity);
      var card = document.createElement('div');
      card.className = 'dex-card' + (unlocked ? '' : ' is-locked') + (item.id === save.activeId ? ' is-active' : '');
      card.setAttribute('data-item-id', item.id);

      if (unlocked && item.id === save.activeId) {
        var activeTag = document.createElement('span');
        activeTag.className = 'dex-active-tag';
        activeTag.textContent = '当前';
        card.appendChild(activeTag);
      }

      var thumb = document.createElement('canvas');
      thumb.className = 'dex-thumb';
      Renderer.drawThumbnail(thumb, item, {
        size: 74,
        silhouette: !unlocked,
        dots: unlocked ? getThumbDots(item.id) : []
      });
      card.appendChild(thumb);

      var nameEl = document.createElement('div');
      nameEl.className = 'dex-name';
      nameEl.textContent = unlocked ? item.name : '未解锁 #' + item.no;
      card.appendChild(nameEl);

      var meta = document.createElement('div');
      meta.className = 'dex-meta';
      var rBadge = document.createElement('span');
      rBadge.className = 'dex-rarity';
      rBadge.textContent = rarity.label + ' ' + rarity.code;
      rBadge.style.background = unlocked ? rarity.badgeBg : '#e7d9cf';
      rBadge.style.color = unlocked ? rarity.badgeColor : '#947a6f';
      meta.appendChild(rBadge);
      card.appendChild(meta);

      if (unlocked) {
        var shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'dex-share-btn';
        shareBtn.textContent = '查看卡片';
        shareBtn.setAttribute('data-card-id', item.id);
        card.appendChild(shareBtn);
      }

      els.collectionGrid.appendChild(card);
    }
  }

  function openCollectionModal() {
    save.seenNew = true;
    persistSave();
    renderCollection();
    els.resetConfirmBtn.hidden = true;
    els.resetBtn.hidden = false;
    els.collectionModal.hidden = false;
    updateHUD();
  }

  function closeCollectionModal() {
    els.collectionModal.hidden = true;
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
  }

  function registerSquishCount(nowMs, x, y, extraProgress) {
    save.squishes += 1;
    if (nowMs - lastSquishAt <= 1500) {
      streak += 1;
    } else {
      streak = 1;
    }
    lastSquishAt = nowMs;
    if (streak > save.bestStreak) {
      save.bestStreak = streak;
    }
    if (streak > 0 && streak % 5 === 0) {
      Physics.spawnPopup(state, x, y - 48, '连捏 x' + streak, '#C94F42');
    }
    addProgress(extraProgress);
  }

  function handleShatterFeedback() {
    save.shatters += 1;
    AudioSynth.playShatter(0.95);
    AudioSynth.vibrate([26, 18, 16]);
    addProgress(22);
    updateShellStatus();
  }

  function handleBurstFeedback() {
    save.shatters += 1;
    if (typeof AudioSynth.playBurst === 'function') {
      AudioSynth.playBurst(0.95, activeItem.material);
    } else {
      AudioSynth.playShatter(0.95);
    }
    AudioSynth.vibrate([32, 20, 28, 18]);
    addProgress(20);
    updateShellStatus();
  }

  function handleCoalesceFeedback() {
    if (typeof AudioSynth.playCoalesce === 'function') {
      AudioSynth.playCoalesce();
    }
    AudioSynth.vibrate(12);
    updateShellStatus();
  }

  function getCanvasCoords(ev) {
    var rect = els.canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top
    };
  }

  function onPointerDown(ev) {
    if (isModalOpen()) return;
    if (ev.button !== undefined && ev.button !== 0) return;

    AudioSynth.unlock();
    if (!hasInteracted) {
      hasInteracted = true;
      els.touchHint.classList.add('is-faded');
    }

    var pt = getCanvasCoords(ev);
    if (typeof els.canvas.setPointerCapture === 'function') {
      try {
        els.canvas.setPointerCapture(ev.pointerId);
      } catch (err) {
        // ignore capture issues
      }
    }

    var res = Physics.pointerDown(state, ev.pointerId, pt.x, pt.y);
    if (res.inside) {
      AudioSynth.playPress(res.intensity, activeItem.material);
      AudioSynth.vibrate(res.intensity > 0.72 ? 14 : 9);
      registerSquishCount(Date.now(), pt.x, pt.y, 12 + Math.round(res.intensity * 6));
      if (res.bursted) {
        handleBurstFeedback();
      } else if (res.shattered) {
        handleShatterFeedback();
      } else if (res.crackedStage > 0) {
        AudioSynth.playCrackTick(res.intensity);
        updateShellStatus();
      } else {
        updateShellStatus();
      }
    }
  }

  function onPointerMove(ev) {
    if (isModalOpen()) return;
    var pt = getCanvasCoords(ev);
    var res = Physics.pointerMove(state, ev.pointerId, pt.x, pt.y);
    if (!res.moved) return;

    AudioSynth.playKnead(res.intensity, res.speed);
    kneadAccum += res.speed;
    dragProgressAccum += res.speed;
    if (dragProgressAccum >= 4.2) {
      dragProgressAccum = 0;
      addProgress(5);
    }
    if (res.bursted) {
      handleBurstFeedback();
    } else if (res.shattered) {
      handleShatterFeedback();
    } else if (res.crackedStage > 0) {
      AudioSynth.playCrackTick(res.intensity);
      updateShellStatus();
    }
  }

  function onPointerUpOrCancel(ev) {
    if (typeof els.canvas.releasePointerCapture === 'function') {
      try {
        els.canvas.releasePointerCapture(ev.pointerId);
      } catch (err) {
        // ignore
      }
    }
    var res = Physics.pointerUp(state, ev.pointerId);
    if (res.released && res.peak >= 0.14) {
      AudioSynth.playRelease(res.peak, activeItem.material);
      if (res.peak > 0.65 && Math.random() < 0.45) {
        Physics.spawnPopup(state, state.centerX, state.centerY - state.baseRadius * 0.68, 'Q弹~', activeItem.ink);
      }
    }
  }

  function bindEvents() {
    els.canvas.addEventListener('pointerdown', onPointerDown);
    els.canvas.addEventListener('pointermove', onPointerMove);
    els.canvas.addEventListener('pointerup', onPointerUpOrCancel);
    els.canvas.addEventListener('pointercancel', onPointerUpOrCancel);
    els.canvas.addEventListener('lostpointercapture', onPointerUpOrCancel);

    els.muteBtn.addEventListener('click', function () {
      var muted = AudioSynth.toggleMute();
      save.muted = muted;
      if (!muted) {
        AudioSynth.unlock();
        AudioSynth.playSwitch();
      }
      persistSave();
      updateMuteUI();
    });

    els.openCollection.addEventListener('click', function () {
      AudioSynth.unlock();
      AudioSynth.playSwitch();
      openCollectionModal();
    });

    els.closeCollection.addEventListener('click', closeCollectionModal);
    els.collectionModal.addEventListener('click', function (ev) {
      if (ev.target === els.collectionModal) closeCollectionModal();
    });

    els.collectionGrid.addEventListener('click', function (ev) {
      var cardBtn = ev.target.closest ? ev.target.closest('[data-card-id]') : null;
      if (cardBtn) {
        ev.stopPropagation();
        var item = Catalog.getItemById(cardBtn.getAttribute('data-card-id'));
        openUnlockCard(item, false);
        return;
      }
      var tile = ev.target.closest ? ev.target.closest('[data-item-id]') : null;
      if (!tile) return;
      var id = tile.getAttribute('data-item-id');
      if (save.unlocked.indexOf(id) === -1) {
        showToast('继续捏压充能即可随机解锁');
        return;
      }
      equipItem(id);
      closeCollectionModal();
    });

    els.resetBtn.addEventListener('click', function () {
      els.resetBtn.hidden = true;
      els.resetConfirmBtn.hidden = false;
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () {
        els.resetConfirmBtn.hidden = true;
        els.resetBtn.hidden = false;
      }, 4000);
    });

    els.resetConfirmBtn.addEventListener('click', function () {
      var muted = save.muted;
      save = defaultSave();
      save.muted = muted;
      streak = 0;
      equipItem(save.activeId);
      renderCollection();
      els.resetConfirmBtn.hidden = true;
      els.resetBtn.hidden = false;
      showToast('已重置为初始白桃奶冻');
    });

    els.equipBtn.addEventListener('click', function () {
      if (modalItem) {
        equipItem(modalItem.id);
      }
      closeUnlockCard();
    });

    els.closeUnlockBtn.addEventListener('click', closeUnlockCard);
    els.unlockModal.addEventListener('click', function (ev) {
      if (ev.target === els.unlockModal) closeUnlockCard();
    });

    els.copyCardBtn.addEventListener('click', function () {
      if (!modalItem) return;
      var text = Catalog.buildShareText(modalItem, save.unlocked.length);
      if (Platform && typeof Platform.copyText === 'function') {
        Promise.resolve(Platform.copyText(text)).then(function (res) {
          showToast(res && res.ok ? '文案已复制，快去晒款吧！' : '复制受限，可直接截图卡片');
        }).catch(function () {
          showToast('复制受限，可直接截图卡片');
        });
      } else {
        showToast('可直接截图分享卡片');
      }
    });

    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () {
      setTimeout(resizeCanvas, 80);
    });
  }

  function frame(ts) {
    if (!lastTime) lastTime = ts;
    var dt = (ts - lastTime) / 1000;
    lastTime = ts;
    var holdRes = Physics.step(state, dt);
    if (holdRes.bursted) {
      handleBurstFeedback();
    } else if (holdRes.shattered) {
      handleShatterFeedback();
    } else if (holdRes.coalesced) {
      handleCoalesceFeedback();
    } else if (holdRes.crackedStage > 0) {
      AudioSynth.playCrackTick(0.68);
      updateShellStatus();
    } else if (
      (state.burstPhase === 'coalescing' && !els.shellStatus.classList.contains('is-coalescing')) ||
      (state.burstPhase === 'whole' && (els.shellStatus.classList.contains('is-bursting') || els.shellStatus.classList.contains('is-coalescing'))) ||
      (state.burstPhase === 'whole' && state.burstStress >= 0.45 && els.shellStatus.hidden) ||
      (state.burstPhase === 'whole' && !activeItem.hasShell && state.burstStress < 0.45 && !els.shellStatus.hidden) ||
      (activeItem.hasShell && state.shellState === 'intact' && els.shellStatus.classList.contains('is-broken'))
    ) {
      updateShellStatus();
    }

    Renderer.render(ctx, viewW, viewH, state);
    requestAnimationFrame(frame);
  }

  function init() {
    if (ViewportGuard && typeof ViewportGuard.install === 'function') {
      ViewportGuard.install();
    }
    if (save.muted) {
      AudioSynth.setMuted(true);
    }
    bindEvents();
    resizeCanvas();
    updateHUD();
    // Immediate first frame draw before first rAF tick
    Renderer.render(ctx, viewW, viewH, state);
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
