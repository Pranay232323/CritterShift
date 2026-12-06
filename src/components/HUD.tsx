import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../game/store";
import type { MovementForm } from "../game/types";

const FORM_META: Record<MovementForm, { label: string; icon: string; color: string }> = {
  roll: { label: "ROLL", icon: "●", color: "#4fd1a5" },
  glide: { label: "GLIDE", icon: "✦", color: "#6fb8e8" },
  magnet: { label: "MAGNET", icon: "⊛", color: "#ff5fae" },
};

function formatTime(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = (totalSec % 60).toFixed(2).padStart(5, "0");
  return `${m}:${s}`;
}

function hapticPulse(ms = 8) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported vibration calls
  }
}

type TouchControl = "left" | "right" | "up" | "down" | "jump";
type TouchAction = "form" | "flip" | "recover";

export default function HUD({
  onPause,
  levelName,
  levelSubtitle,
  worldNumber,
  showTouch,
  onControl,
  onAction,
}: {
  onPause: () => void;
  levelName: string;
  levelSubtitle: string;
  worldNumber: number;
  showTouch: boolean;
  onControl: (control: TouchControl, active: boolean) => void;
  onAction: (action: TouchAction) => void;
}) {
  const hud = useGameStore((s) => s.hud);
  const touchMode = useGameStore((s) => s.save.touchControls);
  const cycleTouchControls = useGameStore((s) => s.cycleTouchControls);
  const meta = FORM_META[hud.form];

  const jumpLabel = hud.form === "glide" ? "FLAP" : hud.magnetAttached ? "LAUNCH" : "JUMP";
  const formReady = hud.canGlide || hud.nearMagnetSurface || hud.magnetAttached || hud.form !== "roll";
  const formLabel =
    hud.form === "glide" || hud.form === "magnet"
      ? "ROLL"
      : hud.nearMagnetSurface
        ? "MAGNET"
        : hud.canGlide
          ? "WINGS"
          : hud.grounded
            ? "SHIFT"
            : "WINGS";

  return (
    <div className="touch-game-surface pointer-events-none absolute inset-0 font-[system-ui]">
      {/* Top HUD bar with safe-area support */}
      <div
        className="flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-4 sm:pt-3"
        style={{
          paddingTop: "max(0.6rem, env(safe-area-inset-top))",
          paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
          paddingRight: "max(0.75rem, env(safe-area-inset-right))",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center rounded-2xl bg-black/45 px-3 py-1.5 text-sm font-bold text-white backdrop-blur-sm ring-1 ring-white/25 md:flex">
            {levelName}
          </div>
          <div className="flex items-center gap-1.5 rounded-2xl bg-black/45 px-2.5 py-1.5 backdrop-blur-sm ring-1 ring-white/25 sm:px-3">
            <span className="text-base sm:text-xl" style={{ color: "#ffd23f" }}>
              ⚡
            </span>
            <span className="text-sm font-bold text-white tabular-nums sm:text-lg">
              {hud.energy}
              <span className="text-white/65">/{hud.totalEnergyInLevel}</span>
            </span>
          </div>
          {hud.totalHidden > 0 && (
            <div className="flex items-center gap-1 rounded-2xl bg-black/45 px-2.5 py-1.5 backdrop-blur-sm ring-1 ring-white/25 sm:px-3">
              <span className="text-sm sm:text-lg" style={{ color: "#9ef2ff" }}>
                ✦
              </span>
              <span className="text-xs font-bold text-white tabular-nums sm:text-sm">
                {hud.hiddenFound}/{hud.totalHidden}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="rounded-2xl bg-black/45 px-2.5 py-1.5 font-mono text-sm font-bold text-white backdrop-blur-sm ring-1 ring-white/25 tabular-nums sm:px-3 sm:text-lg">
            {formatTime(hud.elapsedMs)}
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              hapticPulse(10);
              onAction("recover");
            }}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-2xl bg-black/45 text-base font-bold text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 sm:h-10 sm:w-10"
            aria-label="Recover at checkpoint"
            title="Recover at checkpoint (R)"
          >
            ↻
          </button>
          <button
            type="button"
            onClick={cycleTouchControls}
            className={`pointer-events-auto flex h-9 items-center justify-center gap-1 rounded-2xl px-2.5 text-[11px] font-extrabold ring-1 backdrop-blur-sm transition active:scale-95 sm:h-10 ${
              showTouch
                ? "bg-amber-400/25 text-amber-200 ring-amber-300/45"
                : "bg-black/45 text-white/80 ring-white/25 hover:bg-black/65"
            }`}
            aria-label={`Touch controls: ${touchMode}`}
            title={`Touch HUD mode: ${touchMode.toUpperCase()} (tap to switch)`}
          >
            <span>🎮</span>
            <span className="hidden sm:inline uppercase">{touchMode}</span>
          </button>
          <button
            type="button"
            onClick={onPause}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-2xl bg-black/45 text-lg text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 sm:h-10 sm:w-10 sm:text-xl"
            aria-label="Pause"
          >
            ❚❚
          </button>
        </div>
      </div>

      {/* Stage name chip on smaller screens & journey progress bar */}
      <div className="absolute left-1/2 top-[max(3.15rem,calc(env(safe-area-inset-top)+2.65rem))] flex w-40 -translate-x-1/2 flex-col items-center sm:w-52 md:top-[max(0.7rem,env(safe-area-inset-top))]">
        <div className="mb-1 max-w-[52vw] truncate rounded-full bg-black/40 px-2.5 py-0.5 text-center text-[10px] font-bold text-white md:hidden">
          #{worldNumber} · {levelName}
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-black/45 ring-1 ring-white/30 sm:h-2.5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-[width] duration-150"
            style={{ width: `${hud.progress * 100}%` }}
          />
        </div>
        <div className="mt-1 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-widest text-white backdrop-blur-sm sm:text-[10px]">
          {Math.round(hud.progress * 100)}% journey
        </div>
      </div>

      {/* World intro banner */}
      {hud.elapsedMs < 2400 && (
        <div
          className="absolute left-1/2 top-20 -translate-x-1/2 rounded-2xl bg-slate-950/65 px-5 py-2 text-center text-white shadow-xl ring-1 ring-white/25 backdrop-blur-md transition-opacity duration-500 [@media(max-height:460px)]:top-14 sm:top-20 sm:py-2.5"
          style={{ opacity: hud.elapsedMs > 1900 ? 0 : 1 }}
        >
          <div className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-amber-300">
            World {worldNumber}
          </div>
          <div className="text-base font-black leading-tight sm:text-lg">{levelName}</div>
          <div className="mt-0.5 hidden text-xs font-medium text-white/80 sm:block">{levelSubtitle}</div>
        </div>
      )}

      {/* Respawn flash banner */}
      {hud.recovering && (
        <div className="absolute left-1/2 top-1/3 -translate-x-1/2 rounded-full bg-rose-600/90 px-5 py-2 text-xs font-extrabold tracking-wide text-white shadow-xl ring-2 ring-white/40 backdrop-blur-sm sm:text-sm">
          ↻ Recovering at checkpoint...
        </div>
      )}

      {/* Form & wing telemetry */}
      <div
        className={`absolute flex flex-col items-start gap-1.5 transition-all ${
          showTouch
            ? hud.magnetAttached
              ? "bottom-40 [@media(max-height:460px)]:bottom-36"
              : "bottom-24"
            : "bottom-4"
        }`}
        style={{
          left: "max(0.75rem, env(safe-area-inset-left))",
        }}
      >
        <div
          className="flex flex-col gap-1 rounded-2xl bg-slate-950/55 px-2.5 py-1.5 ring-2 backdrop-blur-sm transition-colors sm:px-3 sm:py-2"
          style={{ borderColor: meta.color, boxShadow: `0 0 18px ${meta.color}55` }}
        >
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-base sm:text-xl" style={{ color: meta.color }}>
              {meta.icon}
            </span>
            <span className="text-xs font-extrabold tracking-wider text-white sm:text-sm">{meta.label}</span>
          </div>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-black/45 sm:w-24">
            <div
              className={`h-full rounded-full transition-[width] duration-75 ${
                hud.inUpdraft ? "bg-cyan-300" : "bg-sky-300"
              }`}
              style={{ width: `${Math.round(hud.wingEnergy * 100)}%` }}
            />
          </div>
        </div>
        {!showTouch && (
          <>
            <div className="rounded-xl bg-black/45 px-2.5 py-1 text-xs font-semibold text-white/90 backdrop-blur-sm">
              {hud.nearMagnetSurface || hud.form === "magnet"
                ? "Q · magnet rails"
                : hud.inUpdraft
                  ? "Updraft · unlimited wings"
                  : hud.form === "glide"
                    ? "Hold Space to flap · Q to roll"
                    : hud.grounded
                      ? "Roll · smash crates at high speed"
                      : "Q · deploy wings mid-air"}
            </div>
            <div className="rounded-xl bg-black/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/85 backdrop-blur-sm">
              {hud.magnetAttached ? "On magnet rail" : hud.grounded ? "On the ground" : "In the air"}
            </div>
          </>
        )}
      </div>

      {/* Speedometer */}
      <div
        className={`absolute rounded-2xl bg-black/45 px-2.5 py-1.5 text-right text-white ring-1 ring-white/25 backdrop-blur-sm transition-all sm:px-3 sm:py-2 ${
          showTouch
            ? hud.magnetAttached
              ? "bottom-40 [@media(max-height:460px)]:bottom-36"
              : "bottom-24"
            : "bottom-4"
        }`}
        style={{
          right: "max(0.75rem, env(safe-area-inset-right))",
        }}
      >
        <div className="text-base font-bold tabular-nums leading-none sm:text-xl">{hud.speedKph}</div>
        <div className="text-[9px] font-semibold tracking-widest text-white/70 sm:text-[10px]">KPH</div>
      </div>

      {/* Contextual action banner */}
      {hud.message && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg ring-1 ring-white/25 backdrop-blur-sm animate-pulse sm:px-4 sm:py-2 sm:text-sm ${
            showTouch ? "bottom-24 [@media(max-height:460px)]:top-24 [@media(max-height:460px)]:bottom-auto" : "bottom-20"
          }`}
        >
          {hud.message}
        </div>
      )}

      {/* Brief controls reminder */}
      {hud.elapsedMs >= 2400 && hud.elapsedMs < 7500 && (
        <div
          className="absolute left-1/2 top-20 max-w-[88vw] -translate-x-1/2 rounded-2xl bg-black/50 px-4 py-1.5 text-center text-[11px] font-semibold text-white/90 backdrop-blur-sm transition-opacity duration-700 [@media(max-height:460px)]:top-14 sm:top-20 sm:text-xs"
          style={{ opacity: hud.elapsedMs > 6200 ? 0 : 1 }}
        >
          {showTouch
            ? "Slide ◀ ▶ to steer · Right thumb: JUMP / WINGS / MAGNET · ↻ Recover"
            : "A/D move · Space jump/flap · Q wings/magnet · W/S/E rail side · R recover"}
        </div>
      )}

      {/* Ergonomic two-thumb mobile touch controls */}
      {showTouch && (
        <>
          {/* Left Thumb: Smooth slide rocker or 4-way Magnet D-Pad */}
          <div
            className="pointer-events-auto absolute bottom-3"
            style={{
              left: "max(0.75rem, env(safe-area-inset-left))",
              bottom: "max(0.75rem, env(safe-area-inset-bottom))",
            }}
          >
            {hud.form === "magnet" && hud.magnetAttached ? (
              <MagnetDPad onControl={onControl} />
            ) : (
              <SteerRocker onControl={onControl} />
            )}
          </div>

          {/* Right Thumb: Flip Side (when magnet) + Form Shift + Primary Jump/Flap/Launch */}
          <div
            className="pointer-events-auto absolute bottom-3 flex flex-col items-end gap-2"
            style={{
              right: "max(0.75rem, env(safe-area-inset-right))",
              bottom: "max(0.75rem, env(safe-area-inset-bottom))",
            }}
          >
            {hud.form === "magnet" && hud.magnetAttached && (
              <TouchActionButton
                label="⇄ FLIP"
                subLabel="Rod Side"
                ariaLabel="Switch side of magnet rod"
                tone="pink"
                onTrigger={() => {
                  hapticPulse(10);
                  onAction("flip");
                }}
              />
            )}
            <div className="flex items-end gap-2">
              <TouchActionButton
                label={formLabel}
                ariaLabel={
                  hud.form === "glide"
                    ? "Return to roll form"
                    : hud.nearMagnetSurface
                      ? "Snap to magnet rails"
                      : "Deploy wings"
                }
                tone={hud.nearMagnetSurface || hud.form === "magnet" ? "pink" : formReady ? "sky" : "slate"}
                dimmed={!formReady}
                onTrigger={() => {
                  hapticPulse(8);
                  onAction("form");
                }}
              />
              <TouchHoldButton
                label={jumpLabel}
                ariaLabel="Jump, flap, or launch"
                tone={hud.form === "glide" ? "sky" : "amber"}
                large
                onPress={(active) => {
                  if (active) hapticPulse(7);
                  onControl("jump", active);
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Dual left/right steering rocker supporting seamless finger sliding across both pedals.
 */
function SteerRocker({ onControl }: { onControl: (control: TouchControl, active: boolean) => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeDirRef = useRef<"left" | "right" | null>(null);
  const [activeDir, setActiveDir] = useState<"left" | "right" | null>(null);

  const setDir = (next: "left" | "right" | null) => {
    const prev = activeDirRef.current;
    if (prev === next) return;
    if (prev) onControl(prev, false);
    if (next) {
      hapticPulse(5);
      onControl(next, true);
    }
    activeDirRef.current = next;
    setActiveDir(next);
  };

  useEffect(() => {
    return () => {
      if (activeDirRef.current) onControl(activeDirRef.current, false);
    };
  }, [onControl]);

  const pickDir = (clientX: number): "left" | "right" => {
    const el = containerRef.current;
    if (!el) return "right";
    const rect = el.getBoundingClientRect();
    return clientX < rect.left + rect.width * 0.48 ? "left" : "right";
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDir(pickDir(e.clientX));
      }}
      onPointerMove={(e) => {
        if (!e.buttons && e.pointerType !== "touch") return;
        if (activeDirRef.current === null) return;
        setDir(pickDir(e.clientX));
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        setDir(null);
      }}
      onPointerCancel={() => setDir(null)}
      onContextMenu={(e) => e.preventDefault()}
      className="touch-none select-none flex h-16 w-[10.25rem] overflow-hidden rounded-3xl bg-slate-950/60 shadow-xl ring-1 ring-white/35 backdrop-blur-md sm:h-[4.25rem] sm:w-[11rem]"
      role="group"
      aria-label="Steering rocker"
    >
      <div
        className={`flex flex-1 flex-col items-center justify-center border-r border-white/15 transition-colors ${
          activeDir === "left" ? "bg-amber-400/85 text-amber-950" : "text-white"
        }`}
      >
        <span className="text-xl font-black leading-none">◀</span>
        <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider opacity-80">Back</span>
      </div>
      <div
        className={`flex flex-[1.15] flex-col items-center justify-center transition-colors ${
          activeDir === "right" ? "bg-emerald-400/90 text-emerald-950" : "text-white"
        }`}
      >
        <span className="text-xl font-black leading-none">▶</span>
        <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider opacity-80">Drive</span>
      </div>
    </div>
  );
}

/**
 * Compact 4-way D-Pad displayed while attached to a magnet rail so the player
 * can travel along rails and switch rod sides smoothly with one thumb.
 */
function MagnetDPad({ onControl }: { onControl: (control: TouchControl, active: boolean) => void }) {
  useEffect(() => {
    return () => {
      onControl("up", false);
      onControl("down", false);
      onControl("left", false);
      onControl("right", false);
    };
  }, [onControl]);

  return (
    <div className="flex flex-col items-center gap-1 rounded-3xl bg-slate-950/60 p-2 shadow-xl ring-1 ring-pink-400/45 backdrop-blur-md">
      <TouchHoldButton
        label="▲"
        ariaLabel="Climb up or switch to top of rail"
        tone="pink"
        compact
        onPress={(active) => onControl("up", active)}
      />
      <div className="flex gap-1">
        <TouchHoldButton
          label="◀"
          ariaLabel="Move left or switch to left side of rod"
          tone="pink"
          compact
          onPress={(active) => onControl("left", active)}
        />
        <TouchHoldButton
          label="▼"
          ariaLabel="Climb down or switch to bottom of rail"
          tone="pink"
          compact
          onPress={(active) => onControl("down", active)}
        />
        <TouchHoldButton
          label="▶"
          ariaLabel="Move right or switch to right side of rod"
          tone="pink"
          compact
          onPress={(active) => onControl("right", active)}
        />
      </div>
      <div className="text-[9px] font-extrabold uppercase tracking-wider text-pink-200/90">Rail &amp; Side</div>
    </div>
  );
}

function TouchHoldButton({
  label,
  ariaLabel,
  tone = "amber",
  large = false,
  compact = false,
  onPress,
}: {
  label: string;
  ariaLabel: string;
  tone?: "amber" | "sky" | "pink";
  large?: boolean;
  compact?: boolean;
  onPress: (active: boolean) => void;
}) {
  const [pressed, setPressed] = useState(false);

  const toneClass =
    tone === "sky"
      ? pressed
        ? "bg-sky-400 text-slate-950 ring-sky-200"
        : "bg-sky-500/35 text-white ring-sky-300/60"
      : tone === "pink"
        ? pressed
          ? "bg-pink-400 text-slate-950 ring-pink-200"
          : "bg-slate-900/75 text-pink-100 ring-pink-400/55"
        : pressed
          ? "bg-amber-400 text-amber-950 ring-amber-200"
          : "bg-amber-400/25 text-amber-100 ring-amber-300/60";

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setPressed(true);
        onPress(true);
      }}
      onPointerUp={(event) => {
        event.preventDefault();
        setPressed(false);
        onPress(false);
      }}
      onPointerCancel={() => {
        setPressed(false);
        onPress(false);
      }}
      onContextMenu={(event) => event.preventDefault()}
      className={`touch-none select-none font-black tracking-wide shadow-xl ring-2 backdrop-blur-md transition-transform ${
        compact
          ? "flex h-11 w-12 items-center justify-center rounded-xl text-base"
          : large
            ? "flex h-16 min-w-[5.5rem] items-center justify-center rounded-3xl px-4 text-sm sm:h-[4.25rem]"
            : "flex h-14 min-w-[4.5rem] items-center justify-center rounded-2xl px-3 text-xs"
      } ${pressed ? "scale-95" : ""} ${toneClass}`}
    >
      {label}
    </button>
  );
}

function TouchActionButton({
  label,
  subLabel,
  ariaLabel,
  tone = "sky",
  dimmed = false,
  onTrigger,
}: {
  label: string;
  subLabel?: string;
  ariaLabel: string;
  tone?: "sky" | "pink" | "slate";
  dimmed?: boolean;
  onTrigger: () => void;
}) {
  const [pressed, setPressed] = useState(false);

  const toneClass =
    tone === "pink"
      ? "bg-pink-500/80 text-white ring-pink-200/80"
      : tone === "sky"
        ? "bg-sky-500/75 text-white ring-sky-200/80"
        : "bg-slate-950/60 text-white/85 ring-white/30";

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        setPressed(true);
        onTrigger();
      }}
      onPointerUp={(event) => {
        event.preventDefault();
        setPressed(false);
      }}
      onPointerCancel={() => setPressed(false)}
      onContextMenu={(event) => event.preventDefault()}
      className={`touch-none select-none flex flex-col items-center justify-center rounded-2xl px-3.5 py-2.5 shadow-xl ring-2 backdrop-blur-md transition ${
        subLabel ? "min-h-[3rem] min-w-[5.25rem]" : "h-14 min-w-[4.75rem]"
      } ${dimmed ? "opacity-50" : "opacity-100"} ${pressed ? "scale-95 brightness-110" : ""} ${toneClass}`}
    >
      <span className="text-xs font-black tracking-wide leading-none">{label}</span>
      {subLabel && <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider opacity-85">{subLabel}</span>}
    </button>
  );
}
