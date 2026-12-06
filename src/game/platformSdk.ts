type PortalKind = "crazygames" | "poki" | "standalone";

interface CrazyGamesSDKv3 {
  init: () => Promise<void>;
  game: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime?: () => void;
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
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private gameplayActive = false;
  private adInFlight = false;

  supportsAds(): boolean {
    return this.portal === "crazygames" || this.portal === "poki";
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.runInit();
    return this.initPromise;
  }

  private async runInit(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (this.portal === "crazygames") {
      const sdk = window.CrazyGames?.SDK;
      if (!sdk) return;
      try {
        await sdk.init();
        sdk.game?.loadingStart?.();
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
