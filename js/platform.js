/**
 * Адаптер платформ (VK Games + Пикабу Игры PkbSDK) с безопасным фолбэком вне площадок.
 * - Инициализация VKWebAppInit / PkbSDK.init() + gameStarted()
 * - Автоматический мьют звука при показе рекламы и сворачивании окна
 * - Interstitial / Fullscreen с грейс-периодом (120с) и кулдауном (90с / 120с)
 * - Rewarded-видео со строгой проверкой результата (result / reward === true)
 * - Облачные сохранения (VK Cloud Storage и Pikabu sdk.storage)
 */

const INTERSTITIAL_GRACE_MS = 120_000;
const INTERSTITIAL_COOLDOWN_MS = 90_000;
const VK_STORAGE_LIMIT = 3900;
const BRIDGE_TIMEOUT_MS = 1800;

function withTimeout(promise, ms = BRIDGE_TIMEOUT_MS) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Platform SDK timeout')), ms))
  ]);
}

function hasVKLaunchParams() {
  try {
    const s = typeof window !== 'undefined' ? window.location?.search || '' : '';
    return /[?&](vk_app_id|vk_user_id|vk_platform)=/.test(s);
  } catch (_) { return false; }
}

function isEmbeddedIframe() {
  try {
    return typeof window !== 'undefined' && window.parent !== window;
  } catch (_) { return true; }
}

class PlatformAdapter {
  constructor() {
    this.bridge = null;
    this.pkb = null;
    this.isVK = false;
    this.isPikabu = false;
    this.initialized = false;
    this.gameStartedSent = false;
    this.mockAds = false;
    this.startedAt = Date.now();
    this.lastInterstitialAt = 0;
    this.adBusy = false;
    this.bannerShown = false;
    this._muteHandler = null;
  }

  /** Регистрирует колбэк для мьюта/размьюта звука (Audio.setAdMuted) */
  setMuteHandler(fn) {
    this._muteHandler = fn;
  }

  async init() {
    if (this.initialized) return this.isVK || this.isPikabu;
    this.initialized = true;
    this.startedAt = Date.now();

    try {
      const search = typeof window !== 'undefined' ? window.location?.search || '' : '';
      this.mockAds = search.includes('mockAds=1');
    } catch (_) { this.mockAds = false; }

    // 1. Проверка среды VK Games
    let bridge = typeof window !== 'undefined' ? window.vkBridge : null;
    if (!bridge && hasVKLaunchParams()) {
      const deadline = Date.now() + 1500;
      while (!bridge && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        bridge = typeof window !== 'undefined' ? window.vkBridge : null;
      }
    }

    const inVK = bridge && typeof bridge.send === 'function' && (
      hasVKLaunchParams()
      || (typeof bridge.isEmbedded === 'function' && bridge.isEmbedded())
      || (typeof bridge.isWebView === 'function' && bridge.isWebView())
    );

    if (inVK) {
      this.bridge = bridge;
      try {
        await withTimeout(bridge.send('VKWebAppInit'), BRIDGE_TIMEOUT_MS);
        this.isVK = true;
        if (typeof bridge.subscribe === 'function') {
          bridge.subscribe((ev) => {
            const type = ev?.detail?.type;
            if (type === 'VKWebAppViewHide') this._setMuted(true);
            else if (type === 'VKWebAppViewRestore') this._setMuted(false);
          });
        }
        bridge.send('VKWebAppCheckNativeAds', { ad_format: 'reward' }).catch(() => {});
        bridge.send('VKWebAppCheckNativeAds', { ad_format: 'interstitial' }).catch(() => {});
        return true;
      } catch (_) {
        this.isVK = false;
      }
    }

    // 2. Проверка среды Пикабу Игры (PkbSDK работает только внутри iframe площадки или тестового окружения)
    let pkbGlobal = typeof window !== 'undefined' ? window.PkbSDK : null;
    if (!pkbGlobal && isEmbeddedIframe()) {
      const deadline = Date.now() + 1500;
      while (!pkbGlobal && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        pkbGlobal = typeof window !== 'undefined' ? window.PkbSDK : null;
      }
    }

    if (pkbGlobal && typeof pkbGlobal.init === 'function' && isEmbeddedIframe()) {
      try {
        const sdk = await withTimeout(pkbGlobal.init(), BRIDGE_TIMEOUT_MS);
        if (sdk) {
          this.pkb = sdk;
          this.isPikabu = true;
          if (typeof sdk.on === 'function') {
            sdk.on('storageSaveError', (reason) => {
              console.warn('[PkbSDK] storageSaveError:', reason);
            });
          }
          return true;
        }
      } catch (_) {
        this.isPikabu = false;
      }
    }

    return false;
  }

  /** Сообщает платформе Пикабу Игры о полной загрузке и готовности первого экрана */
  notifyGameStarted() {
    if (this.gameStartedSent) return;
    this.gameStartedSent = true;
    if (this.isPikabu && this.pkb && typeof this.pkb.gameStarted === 'function') {
      try { this.pkb.gameStarted(); } catch (_) {}
    }
  }

  /** Можно ли показывать кнопки Rewarded-рекламы */
  canShowRewarded() {
    if (this.isPikabu) return Boolean(this.pkb?.ads?.rewarded?.isSupported) || this.mockAds;
    return this.isVK || this.mockAds;
  }

  _setMuted(muted) {
    try { if (this._muteHandler) this._muteHandler(Boolean(muted)); } catch (_) {}
  }

  /** Показ полноэкранной рекламы только в естественных паузах и с кулдауном */
  async showInterstitial(force = false) {
    if (this.adBusy) return false;
    const now = Date.now();
    if (!force) {
      if (now - this.startedAt < INTERSTITIAL_GRACE_MS) return false;
      if (now - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) return false;
    }

    if (this.isPikabu && this.pkb?.ads?.fullscreen) {
      this.adBusy = true;
      try {
        const canShow = await this.pkb.ads.fullscreen.canShow();
        if (!canShow) return false;
        this._setMuted(true);
        const res = await this.pkb.ads.fullscreen.show();
        if (res?.rendered) this.lastInterstitialAt = Date.now();
        return Boolean(res?.rendered);
      } catch (_) {
        return false;
      } finally {
        this._setMuted(false);
        this.adBusy = false;
      }
    }

    if (!this.isVK) {
      if (!this.mockAds) return false;
      this.lastInterstitialAt = now;
      return true;
    }

    this.adBusy = true;
    this._setMuted(true);
    try {
      const res = await this.bridge.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' });
      if (res?.result) this.lastInterstitialAt = Date.now();
      return Boolean(res?.result);
    } catch (_) {
      return false;
    } finally {
      this._setMuted(false);
      this.adBusy = false;
    }
  }

  /** Показ рекламы за вознаграждение; награда выдаётся только при подтверждении просмотра */
  async showRewarded() {
    if (this.adBusy) return false;

    if (this.isPikabu && this.pkb?.ads?.rewarded) {
      this.adBusy = true;
      try {
        const canShow = await this.pkb.ads.rewarded.canShow();
        if (!canShow) return Boolean(this.mockAds);
        this._setMuted(true);
        const res = await this.pkb.ads.rewarded.show();
        return Boolean(res?.reward);
      } catch (_) {
        return false;
      } finally {
        this._setMuted(false);
        this.adBusy = false;
      }
    }

    if (!this.isVK) {
      return Boolean(this.mockAds);
    }

    this.adBusy = true;
    this._setMuted(true);
    try {
      const res = await this.bridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' });
      return Boolean(res?.result);
    } catch (_) {
      return false;
    } finally {
      this._setMuted(false);
      this.adBusy = false;
    }
  }

  /** Управление нижним баннером (актуально только для VK Games) */
  async setBannerVisible(visible) {
    if (!this.isVK || !this.bridge) return;
    if (visible === this.bannerShown) return;
    try {
      if (visible) {
        const res = await this.bridge.send('VKWebAppShowBannerAd', { banner_location: 'bottom' });
        this.bannerShown = Boolean(res?.result);
      } else {
        await this.bridge.send('VKWebAppHideBannerAd');
        this.bannerShown = false;
      }
    } catch (_) {
      this.bannerShown = false;
    }
  }

  /** Сохраняет данные в облачное хранилище активной платформы */
  async cloudSave(key, value) {
    if (this.isPikabu && this.pkb?.storage) {
      try {
        const str = String(value ?? '');
        if (!str) {
          this.pkb.storage.remove(key);
        } else {
          let parsed = str;
          try { parsed = JSON.parse(str); } catch (_) {}
          this.pkb.storage.set(key, parsed);
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    if (!this.isVK || !this.bridge) return false;
    const str = String(value ?? '');
    if (str.length > VK_STORAGE_LIMIT) return false;
    try {
      await withTimeout(this.bridge.send('VKWebAppStorageSet', { key, value: str }), BRIDGE_TIMEOUT_MS);
      return true;
    } catch (_) {
      return false;
    }
  }

  /** Читает ключи из облачного хранилища активной платформы */
  async cloudLoad(keys) {
    if (this.isPikabu && this.pkb?.storage) {
      const out = {};
      (keys || []).forEach((key) => {
        try {
          const val = this.pkb.storage.get(key);
          if (val !== undefined && val !== null) {
            out[key] = typeof val === 'string' ? val : JSON.stringify(val);
          }
        } catch (_) {}
      });
      return out;
    }

    if (!this.isVK || !this.bridge) return {};
    try {
      const res = await withTimeout(this.bridge.send('VKWebAppStorageGet', { keys }), BRIDGE_TIMEOUT_MS);
      const out = {};
      (res?.keys || []).forEach((item) => {
        if (item && item.key && item.value) out[item.key] = item.value;
      });
      return out;
    } catch (_) {
      return {};
    }
  }
}

export const Platform = new PlatformAdapter();
