type PortalKind = "crazygames" | "poki" | "standalone";

interface CrazyGamesSettings {
  muteAudio?: boolean;
}

interface CrazyGamesSDKv3 {
  init: () => Promise<void>;
  game: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime?: () => void;
    settings?: CrazyGamesSettings;
    addSettingsChangeListener?: (cb: (settings: CrazyGamesSettings) => void) => void;
  };
  data?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  };
  ad: {
    requestAd: (
      type: "midgame" | "rewarded",
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
}

interface PokiSDKv2 {
  init: () => Promise<void>;
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
  commercialBreak: (cb?: () => void) => Promise<void>;
  rewardedBreak: (cb?: () => void) => Promise<boolean>;
}

declare global {
  interface ImportMeta {
    readonly env?: {
      readonly MODE?: string;
    };
  }
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDKv3 };
    PokiSDK?: PokiSDKv2;
  }
}

function resolvePortal(): PortalKind {
  const mode = import.meta.env?.MODE;
  if (mode === "crazygames") return "crazygames";
  if (mode === "poki") return "poki";
  return "standalone";
}

class PlatformSdkAdapter {
  readonly portal: PortalKind = resolvePortal();
  private sdkReady = false;
  private initPromise: Promise<void> | null = null;
  private gameplayActive = false;
  private adInFlight = false;
  private muteChangeCb: ((muted: boolean) => void) | null = null;

  supportsAds(): boolean {
    return this.portal === "crazygames" || this.portal === "poki";
  }

  init(onPortalMuteChange?: (muted: boolean) => void): Promise<void> {
    if (onPortalMuteChange) this.muteChangeCb = onPortalMuteChange;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.runInit();
    return this.initPromise;
  }

  private async runInit(): Promise<void> {
    if (this.portal === "crazygames") {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return;
      try {
        await sdk.init();
        this.sdkReady = true;
        sdk.game?.loadingStart?.();
        if (sdk.game?.settings?.muteAudio !== undefined) {
          this.muteChangeCb?.(Boolean(sdk.game.settings.muteAudio));
        }
        sdk.game?.addSettingsChangeListener?.((newSettings) => {
          if (newSettings.muteAudio !== undefined) {
            this.muteChangeCb?.(Boolean(newSettings.muteAudio));
          }
        });
        sdk.game?.loadingStop?.();
      } catch {
        // Ad-blocker or standalone preview; never block gameplay
      }
      return;
    }

    if (this.portal === "poki") {
      const sdk = window.PokiSDK;
      if (!sdk) return;
      try {
        await sdk.init();
        this.sdkReady = true;
      } catch {
        // Ad-blocker fallback: proceed gracefully
      }
      try {
        sdk.gameLoadingFinished?.();
      } catch {
        // Ignore if unavailable
      }
    }
  }

  readCloudData(key: string): string | null {
    if (this.portal !== "crazygames" || !this.sdkReady) return null;
    try {
      return window.CrazyGames?.SDK?.data?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  writeCloudData(key: string, value: string): void {
    if (this.portal !== "crazygames" || !this.sdkReady) return;
    try {
      window.CrazyGames?.SDK?.data?.setItem(key, value);
    } catch {
      // Ignore if data module is disabled or unavailable
    }
  }

  setGameplayActive(active: boolean) {
    if (this.gameplayActive === active) return;
    this.gameplayActive = active;

    try {
      if (this.portal === "crazygames") {
        const game = window.CrazyGames?.SDK?.game;
        if (!game) return;
        if (active) game.gameplayStart();
        else game.gameplayStop();
      } else if (this.portal === "poki") {
        const sdk = window.PokiSDK;
        if (!sdk) return;
        if (active) sdk.gameplayStart();
        else sdk.gameplayStop();
      }
    } catch {
      // Ignore blocked SDK exceptions
    }
  }

  happytime() {
    if (this.portal !== "crazygames") return;
    try {
      window.CrazyGames?.SDK?.game?.happytime?.();
    } catch {
      // Ignore
    }
  }

  async showMidgameAd(onAdStart: () => void, onAdEnd: () => void): Promise<void> {
    if (this.adInFlight) return;
    this.setGameplayActive(false);

    if (this.portal === "standalone") return;

    this.adInFlight = true;
    try {
      await this.init();
      if (this.portal === "crazygames") {
        const ad = window.CrazyGames?.SDK?.ad;
        if (!ad) return;
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          const guard = window.setTimeout(finish, 45000);
          onAdStart();
          try {
            ad.requestAd("midgame", {
              adStarted: onAdStart,
              adFinished: () => {
                window.clearTimeout(guard);
                finish();
              },
              adError: () => {
                window.clearTimeout(guard);
                finish();
              },
            });
          } catch {
            window.clearTimeout(guard);
            finish();
          }
        });
      } else if (this.portal === "poki") {
        const sdk = window.PokiSDK;
        if (!sdk) return;
        onAdStart();
        await sdk.commercialBreak(onAdStart).catch(() => {});
      }
    } finally {
      this.adInFlight = false;
      onAdEnd();
    }
  }

  async showRewardedAd(onAdStart: () => void, onAdEnd: () => void): Promise<boolean> {
    if (this.adInFlight) return false;
    this.setGameplayActive(false);

    if (this.portal === "standalone") return false;

    this.adInFlight = true;
    try {
      await this.init();
      if (this.portal === "crazygames") {
        const ad = window.CrazyGames?.SDK?.ad;
        if (!ad) return false;
        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
          };
          const guard = window.setTimeout(() => finish(false), 60000);
          onAdStart();
          try {
            ad.requestAd("rewarded", {
              adStarted: onAdStart,
              adFinished: () => {
                window.clearTimeout(guard);
                finish(true);
              },
              adError: () => {
                window.clearTimeout(guard);
                finish(false);
              },
            });
          } catch {
            window.clearTimeout(guard);
            finish(false);
          }
        });
      }
      if (this.portal === "poki") {
        const sdk = window.PokiSDK;
        if (!sdk) return false;
        onAdStart();
        return await sdk.rewardedBreak(onAdStart).catch(() => false);
      }
      return false;
    } finally {
      this.adInFlight = false;
      onAdEnd();
    }
  }
}

export const platformSdk = new PlatformSdkAdapter();
