(() => {
  'use strict';

  if (window.MiniGameShared === undefined || window.MiniGameShared === null) {
    window.MiniGameShared = {};
  }
  const shared = window.MiniGameShared;
  const supported = new Set(['douyin-xiaozhan', 'bilibili-toy', 'xiaohongshu-tool', 'kuaishou-yoola', 'web']);
  const requested = new URLSearchParams(window.location.search).get('platform');
  const agent = navigator.userAgent.toLowerCase();
  const memory = new Map();
  const hooks = new Map();

  function detectPlatform() {
    if (supported.has(requested)) return requested;
    if (agent.includes('bilibili')) return 'bilibili-toy';
    if (agent.includes('xiaohongshu')) return 'xiaohongshu-tool';
    if (agent.includes('kuaishou') || agent.includes('kwai')) return 'kuaishou-yoola';
    return 'douyin-xiaozhan';
  }

  function registerHooks(platform, implementations) {
    if (!supported.has(platform)) return false;
    hooks.set(platform, implementations);
    return true;
  }

  function withStorageHook(operation, nativeStorage, key, value) {
    const fallback = error => {
      console.warn('[PlatformAdapter] host-' + operation, { name: error && error.name });
      return nativeStorage(key, value);
    };
    try {
      const platformHooks = hooks.get(detectPlatform());
      const hook = platformHooks ? platformHooks[operation] : undefined;
      if (typeof hook === 'function') {
        const result = hook(key, value);
        if (result && typeof result.then === 'function') return Promise.resolve(result).catch(fallback);
        return result;
      }
    } catch (error) {
      return fallback(error);
    }
    return nativeStorage(key, value);
  }

  function readLocalStorage(key, fallback) {
    if (memory.has(key)) return memory.get(key);
    try {
      const storage = window.localStorage;
      if (!storage) return fallback;
      const value = storage.getItem(key);
      return value !== null && value !== undefined ? value : fallback;
    } catch (error) {
      console.warn('[PlatformAdapter] storage-read', { name: error && error.name });
      return fallback;
    }
  }

  function writeLocalStorage(key, value) {
    const stored = String(value);
    try {
      const storage = window.localStorage;
      if (storage) {
        storage.setItem(key, stored);
        memory.delete(key);
        return { ok: true, method: 'localStorage' };
      }
    } catch (error) {
      console.warn('[PlatformAdapter] storage-write', { name: error.name });
    }
    memory.set(key, stored);
    return { ok: true, method: 'memory' };
  }

  function getStorageItem(key, fallback) {
    return withStorageHook('getStorageItem', readLocalStorage, key, fallback);
  }

  function setStorageItem(key, value) {
    return withStorageHook('setStorageItem', writeLocalStorage, key, value);
  }

  function copyWithSelection(text) {
    if (typeof document.execCommand !== 'function') return { ok: false, method: 'unavailable' };
    const previousFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;';
    document.body.append(field);
    try {
      field.select();
      field.setSelectionRange(0, text.length);
      return { ok: document.execCommand('copy'), method: 'execCommand' };
    } catch (error) {
      console.warn('[PlatformAdapter] clipboard-selection', { name: error.name });
      return { ok: false, method: 'execCommand' };
    } finally {
      field.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    }
  }

  async function copyText(text) {
    try {
      const platformHooks = hooks.get(detectPlatform());
      const hook = platformHooks ? platformHooks.copyText : undefined;
      if (typeof hook === 'function') {
        const result = await hook(text);
        if (result && result.ok) return result;
      }
    } catch (error) {
      console.warn('[PlatformAdapter] host-copyText', { name: error && error.name });
    }
    try {
      const clipboard = navigator.clipboard;
      if (clipboard && typeof clipboard.writeText === 'function') {
        await clipboard.writeText(text);
        return { ok: true, method: 'clipboard' };
      }
    } catch (error) {
      console.warn('[PlatformAdapter] clipboard-write', { name: error && error.name });
    }
    return copyWithSelection(text);
  }

  shared.PlatformAdapter = { detectPlatform, registerHooks, getStorageItem, setStorageItem, copyText };
})();
