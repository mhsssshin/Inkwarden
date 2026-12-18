/**
 * Safe wrapper around the CrazyGames HTML5 SDK v3.
 *
 * Every call is guarded so the game also runs (a) inside CrazyGames with ads
 * enabled, (b) inside CrazyGames with ads disabled / Basic Launch, (c) with an
 * ad blocker, and (d) as a plain static build where the SDK never loads.
 */
export type AdType = 'midgame' | 'rewarded';
export type SdkEnvironment = 'crazygames' | 'local' | 'disabled';

export interface AdCallbacks {
  onStart?: () => void;
  onFinish?: () => void;
  onError?: (error: unknown) => void;
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: any;
    };
    __inkSdk?: CrazyGamesAdapter;
  }
}

export class CrazyGamesAdapter {
  environment: SdkEnvironment = 'local';
  /** SDK available and initialized inside the CrazyGames frame. */
  available = false;
  adblock = false;
  /** the SDK's locale on CrazyGames; elsewhere (own site, offline file) the browser's language */
  locale = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  private sdk: any = null;
  private sim: 'none' | 'mock' | 'blocked' | 'disabled' = 'none';
  private loading = false;

  readSimulationFlag(): void {
    try {
      const q = new URLSearchParams(window.location.search);
      const ads = q.get('ads');
      if (ads === 'mock' || ads === 'blocked' || ads === 'disabled') this.sim = ads;
    } catch {
      /* ignore */
    }
  }

  async init(): Promise<void> {
    this.readSimulationFlag();

    const sdk = window.CrazyGames?.SDK;
    if (!sdk) {
      this.environment = this.sim === 'disabled' ? 'disabled' : 'local';
      return;
    }

    try {
      const initResult: any = sdk.init();
      if (initResult && typeof initResult.then === 'function') await initResult;
      this.sdk = sdk;
      // SDK v3 reports "crazygames" inside the portal, "local" for a
      // standalone page and "disabled" when the account/ads are switched off.
      const env: string = String(sdk.environment ?? 'local').toLowerCase();
      if (env === 'disabled') {
        this.environment = 'disabled';
        this.available = false;
      } else if (env === 'crazygames') {
        this.environment = 'crazygames';
        this.available = true;
      } else {
        this.environment = 'local';
        this.available = false;
      }
    } catch (err) {
      console.warn('[Inkwarden] CrazyGames SDK init failed, running standalone.', err);
      this.environment = 'local';
      this.available = false;
      this.sdk = null;
      return;
    }

    if (this.available) {
      try {
        const info = this.sdk.user?.systemInfo;
        const loc = info?.locale ?? info?.countryCode ?? this.locale;
        if (typeof loc === 'string' && loc.length) this.locale = loc;
      } catch {
        /* locale is optional */
      }
      try {
        this.adblock = await Promise.resolve(this.sdk.ad?.hasAdblock?.() ?? false);
      } catch {
        this.adblock = false;
      }
    }

    if (this.sim === 'blocked') this.adblock = true;
    if (this.sim === 'disabled') {
      this.environment = 'disabled';
      this.available = false;
    }
  }

  get adsAvailable(): boolean {
    if (this.sim === 'mock') return true;
    if (this.sim === 'blocked' || this.sim === 'disabled') return false;
    if (!this.available) return false;
    if (this.adblock) return false;
    return true;
  }

  loadingStart(): void {
    if (!this.available || this.loading) return;
    this.loading = true;
    try {
      this.sdk?.game?.loadingStart?.();
    } catch (e) {
      console.warn('[Inkwarden] loadingStart failed', e);
    }
  }

  loadingStop(): void {
    if (!this.available || !this.loading) return;
    this.loading = false;
    try {
      this.sdk?.game?.loadingStop?.();
    } catch (e) {
      console.warn('[Inkwarden] loadingStop failed', e);
    }
  }

  gameplayStart(): void {
    if (!this.available) return;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch (e) {
      console.warn('[Inkwarden] gameplayStart failed', e);
    }
  }

  gameplayStop(): void {
    if (!this.available) return;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch (e) {
      console.warn('[Inkwarden] gameplayStop failed', e);
    }
  }

  happytime(): void {
    if (!this.available) return;
    try {
      this.sdk?.game?.happytime?.();
    } catch (e) {
      console.warn('[Inkwarden] happytime failed', e);
    }
  }

  requestAd(type: AdType, cb: AdCallbacks): void {
    // Unavailable environments fail fast and cleanly instead of hanging.
    if (!this.adsAvailable) {
      window.setTimeout(() => cb.onError?.(new Error('ads-unavailable')), 350);
      return;
    }

    if (this.sim === 'mock') {
      cb.onStart?.();
      window.setTimeout(() => cb.onFinish?.(), 1100);
      return;
    }

    try {
      this.sdk.ad.requestAd(type, {
        adStarted: () => cb.onStart?.(),
        adFinished: () => cb.onFinish?.(),
        adError: (error: unknown) => cb.onError?.(error),
      });
    } catch (err) {
      console.warn('[Inkwarden] requestAd threw', err);
      window.setTimeout(() => cb.onError?.(err), 0);
    }
  }

  dataGet(key: string): string | null {
    if (this.available) {
      try {
        const v = this.sdk.data?.getItem?.(key);
        return typeof v === 'string' ? v : null;
      } catch (e) {
        console.warn('[Inkwarden] data.getItem failed, using localStorage', e);
      }
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  dataSet(key: string, value: string): void {
    if (this.available) {
      try {
        this.sdk.data?.setItem?.(key, value);
        // CrazyGames is the single source of truth there; do not shadow it.
        return;
      } catch (e) {
        console.warn('[Inkwarden] data.setItem failed, using localStorage', e);
      }
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* storage may be blocked; progress then lives for the session only */
    }
  }
}
