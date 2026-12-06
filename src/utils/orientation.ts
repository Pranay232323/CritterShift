/**
 * Best-effort request fullscreen + lock screen orientation to landscape.
 * Must be invoked from a user gesture when possible; silently no-ops on
 * browsers that disallow orientation locking (such as non-PWA iOS Safari).
 */
export async function tryLockLandscape(): Promise<boolean> {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  try {
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (!document.fullscreenElement) {
      if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      }
    }
  } catch {
    // Fullscreen rejected or unsupported
  }

  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: "landscape" | "landscape-primary") => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock("landscape");
      return true;
    }
  } catch {
    // Orientation lock unsupported in this browser context
  }
  return false;
}
