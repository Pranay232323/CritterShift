import { useEffect, useState } from "react";
import type { TouchControlsMode } from "../game/types";

export function detectTouchHardware(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(pointer: coarse)").matches) return true;
  if ("ontouchstart" in window) return true;
  return (navigator.maxTouchPoints ?? 0) > 0;
}

export function useIsMobileDevice(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return detectTouchHardware();
  });

  useEffect(() => {
    const check = () => setIsMobile(detectTouchHardware());
    const mq = window.matchMedia?.("(pointer: coarse)");
    mq?.addEventListener?.("change", check);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") setIsMobile(true);
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => {
      mq?.removeEventListener?.("change", check);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  return isMobile;
}

export function useShowTouchControls(mode: TouchControlsMode): boolean {
  const [hasTouch, setHasTouch] = useState<boolean>(() => detectTouchHardware());

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") setHasTouch(true);
    };
    const mq = window.matchMedia?.("(pointer: coarse)");
    const onMqChange = () => setHasTouch(detectTouchHardware());
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    mq?.addEventListener?.("change", onMqChange);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      mq?.removeEventListener?.("change", onMqChange);
    };
  }, []);

  if (mode === "on") return true;
  if (mode === "off") return false;
  return hasTouch;
}

export function useMobilePortrait(): boolean {
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return detectTouchHardware() && window.innerHeight > window.innerWidth;
  });

  useEffect(() => {
    const check = () => {
      setIsPortraitMobile(detectTouchHardware() && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener("resize", check);
    window.addEventListener("orientationchange", check);
    const mq = window.matchMedia?.("(pointer: coarse)");
    mq?.addEventListener?.("change", check);
    return () => {
      window.removeEventListener("resize", check);
      window.removeEventListener("orientationchange", check);
      mq?.removeEventListener?.("change", check);
    };
  }, []);

  return isPortraitMobile;
}
