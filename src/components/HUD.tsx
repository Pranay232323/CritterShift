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
  isMobile,
  onControl,
  onAction,
}: {
  onPause: () => void;
  levelName: string;
  levelSubtitle: string;
  worldNumber: number;
  showTouch: boolean;
  isMobile: boolean;
  onControl: (control: TouchControl, active: boolean) => void;
  onAction: (action: TouchAction) => void;
}) {
  const hud = useGameStore((s) => s.hud);
  const touchMode = useGameStore((s) => s.save.touchControls);
  const cycleTouchControls = useGameStore((s) => s.cycleTouchControls);
  const meta = FORM_META[hud.form];

  // Skip costly backdrop-blur layers over 60fps canvas on mobile GPUs while keeping desktop intact.
  const blurSm = isMobile ? "" : "backdrop-blur-sm";
  const blurMd = isMobile ? "" : "backdrop-blur-md";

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
      {/* Top HUD bar */}
      <div
        className="flex items-start justify-between gap-2 px-3 pt-2 sm:px-4 sm:pt-3"
        style={{
          paddingTop: isMobile ? "max(0.45rem, env(safe-area-inset-top))" : undefined,
          paddingLeft: isMobile ? "max(0.65rem, env(safe-area-inset-left))" : undefined,
          paddingRight: isMobile ? "max(0.65rem, env(safe-area-inset-right))" : undefined,
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {!isMobile && (
            <div className={`hidden items-center rounded-2xl bg-black/45 px-3 py-2 text-sm font-bold text-white ${blurSm} ring-1 ring-white/25 sm:flex`}>
              {levelName}
            </div>
          )}
          <div className={`flex items-center gap-1.5 rounded-2xl ${isMobile ? "bg-slate-950/75 px-2.5 py-1" : "bg-black/45 px-3 py-2"} ${blurSm} ring-1 ring-white/25`}>
            <span className={isMobile ? "text-sm" : "text-xl"} style={{ color: "#ffd23f" }}>
              ⚡
            </span>
            <span className={`${isMobile ? "text-xs" : "text-lg"} font-bold text-white tabular-nums`}>
              {hud.energy}
              <span className="text-white/65">/{hud.totalEnergyInLevel}</span>
            </span>
          </div>
          {hud.totalHidden > 0 && (
            <div className={`flex items-center gap-1 rounded-2xl ${isMobile ? "bg-slate-950/75 px-2 py-1" : "bg-black/45 px-3 py-2"} ${blurSm} ring-1 ring-white/25`}>
              <span className={isMobile ? "text-xs" : "text-lg"} style={{ color: "#9ef2ff" }}>
                ✦
              </span>
              <span className="text-xs font-bold text-white tabular-nums sm:text-sm">
                {hud.hiddenFound}/{hud.totalHidden}
              </span>
            </div>
          )}

          {/* On mobile landscape, keep compact Form & Speed chips cleanly in the top strip so playfield stays open */}
          {isMobile && (
            <>
              <div
                className="flex items-center gap-1.5 rounded-2xl bg-slate-950/80 px-2.5 py-1 ring-1"
                style={{ borderColor: meta.color, boxShadow: `0 0 10px ${meta.color}44` }}
              >
                <span className="text-xs" style={{ color: meta.color }}>
                  {meta.icon}
                </span>
                <span className="text-[10px] font-black tracking-wider text-white">{meta.label}</span>
                <div className="h-1.5 w-10 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full ${hud.inUpdraft ? "bg-cyan-300" : "bg-sky-300"}`}
                    style={{ width: `${Math.round(hud.wingEnergy * 100)}%` }}
                  />
                </div>
              </div>
              <div className="rounded-2xl bg-slate-950/75 px-2 py-1 text-[11px] font-black text-white tabular-nums ring-1 ring-white/20">
                {hud.speedKph} <span className="text-[9px] font-bold text-white/65">KPH</span>
              </div>
            </>
          )}
        </div>

        {/* Center Journey bar in flex flow on mobile so it never overlaps top chips or middle playfield */}
        {isMobile && (
          <div className="hidden flex-col items-center px-2 [@media(min-width:540px)]:flex">
            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-950/75 ring-1 ring-white/25 lg:w-44">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-[width] duration-150"
                style={{ width: `${hud.progress * 100}%` }}
              />
            </div>
            <div className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white/85 drop-shadow">
              #{worldNumber} · {Math.round(hud.progress * 100)}%
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className={`rounded-2xl ${isMobile ? "bg-slate-950/75 px-2.5 py-1 text-xs" : "bg-black/45 px-3 py-2 text-lg"} font-mono font-bold text-white ${blurSm} ring-1 ring-white/25 tabular-nums`}>
            {formatTime(hud.elapsedMs)}
          </div>
          {isMobile && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                hapticPulse(10);
                onAction("recover");
              }}
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950/80 text-sm font-bold text-white ring-1 ring-white/25 active:scale-95"
              aria-label="Recover at checkpoint"
              title="Recover at checkpoint"
            >
              ↻
            </button>
          )}
          <button
            type="button"
            onClick={cycleTouchControls}
            className={`pointer-events-auto flex ${isMobile ? "h-8 px-2" : "h-10 px-2.5"} items-center justify-center gap-1 rounded-2xl text-[11px] font-extrabold ring-1 ${blurSm} transition active:scale-95 ${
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
            className={`pointer-events-auto flex ${isMobile ? "h-8 w-8 rounded-xl text-sm bg-slate-950/80" : "h-10 w-10 rounded-2xl text-xl bg-black/45"} items-center justify-center text-white ring-1 ring-white/25 ${blurSm} transition hover:bg-black/65 active:scale-95`}
            aria-label="Pause"
          >
            ❚❚
          </button>
        </div>
      </div>

      {/* Desktop Journey Progress Bar (unchanged from original desktop placement) */}
      {!isMobile && (
        <>
          <div className="absolute left-1/2 top-12 max-w-[50vw] -translate-x-1/2 truncate rounded-full bg-black/40 px-2.5 py-0.5 text-center text-[10px] font-bold text-white sm:hidden">
            {levelName}
          </div>
          <div className="absolute left-1/2 top-[4.6rem] flex w-44 -translate-x-1/2 flex-col items-center sm:top-4 sm:w-52">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/45 ring-1 ring-white/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-[width] duration-150"
                style={{ width: `${hud.progress * 100}%` }}
              />
            </div>
            <div className="mt-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-white backdrop-blur-sm">
              {Math.round(hud.progress * 100)}% journey
            </div>
          </div>
        </>
      )}

      {/* World intro banner */}
      {hud.elapsedMs < 2400 && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 rounded-2xl ${isMobile ? "top-12 bg-slate-950/85 px-4 py-1.5" : "top-24 bg-slate-950/65 px-5 py-2.5 sm:top-20"} text-center text-white shadow-xl ring-1 ring-white/25 ${blurMd} transition-opacity duration-500`}
          style={{ opacity: hud.elapsedMs > 1900 ? 0 : 1 }}
        >
          <div className="text-[10px] font-extrabold uppercase tracking-[0.25em] text-amber-300">
            World {worldNumber}
          </div>
          <div className={`${isMobile ? "text-sm" : "text-lg"} font-black leading-tight`}>{levelName}</div>
          {!isMobile && <div className="mt-0.5 hidden text-xs font-medium text-white/80 sm:block">{levelSubtitle}</div>}
        </div>
      )}

      {/* Respawn flash banner */}
      {hud.recovering && (
        <div className={`absolute left-1/2 top-1/3 -translate-x-1/2 rounded-full bg-rose-600/90 px-5 py-2 text-xs font-extrabold tracking-wide text-white shadow-xl ring-2 ring-white/40 ${blurSm} sm:text-sm`}>
          ↻ Recovering at checkpoint...
        </div>
      )}

      {/* Desktop Form & Speedometer (untouched on desktop!) */}
      {!isMobile && (
        <>
          <div className="absolute bottom-4 left-4 flex flex-col items-start gap-2">
            <div
              className="flex flex-col gap-1.5 rounded-2xl bg-slate-950/55 px-3 py-2 ring-2 backdrop-blur-sm transition-colors"
              style={{ borderColor: meta.color, boxShadow: `0 0 18px ${meta.color}55` }}
            >
              <div className="flex items-center gap-2">
                <span className="text-xl" style={{ color: meta.color }}>
                  {meta.icon}
                </span>
                <span className="text-sm font-extrabold tracking-wider text-white">{meta.label}</span>
              </div>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-black/45">
                <div
                  className={`h-full rounded-full transition-[width] duration-75 ${
                    hud.inUpdraft ? "bg-cyan-300" : "bg-sky-300"
                  }`}
                  style={{ width: `${Math.round(hud.wingEnergy * 100)}%` }}
                />
              </div>
            </div>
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
          </div>

          <div className="absolute bottom-4 right-4 rounded-2xl bg-black/45 px-3 py-2 text-right text-white ring-1 ring-white/25 backdrop-blur-sm">
            <div className="text-xl font-bold tabular-nums leading-none">{hud.speedKph}</div>
            <div className="text-[10px] font-semibold tracking-widest text-white/70">KPH</div>
          </div>
        </>
      )}

      {/* Contextual hint */}
      {hud.message && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full ${isMobile ? "top-12 bg-slate-950/85 px-3.5 py-1 text-xs" : "bottom-24 bg-black/65 px-4 py-2 text-sm"} font-semibold text-white shadow-lg ring-1 ring-white/25 ${blurSm}`}
        >
          {hud.message}
        </div>
      )}

      {/* Brief controls reminder */}
      {hud.elapsedMs >= 2400 && hud.elapsedMs < 7500 && (
        <div
          className={`absolute left-1/2 ${isMobile ? "top-12 bg-slate-950/80 text-[11px]" : "top-16 bg-black/45 text-xs"} max-w-[88vw] -translate-x-1/2 rounded-2xl px-4 py-1.5 text-center font-semibold text-white/90 ${blurSm} transition-opacity duration-700`}
          style={{ opacity: hud.elapsedMs > 6200 ? 0 : 1 }}
        >
          {showTouch
            ? "Left thumb: Steer / Rail D-Pad · Right thumb: JUMP & SHIFT"
            : "A/D move · Space jump/flap · Q wings/magnet · W/S/E rail side · R recover"}
        </div>
      )}

      {/* Ergonomic two-thumb mobile touch controls (shown whenever showTouch is active) */}
      {showTouch && (
        <>
          {/* Left Thumb: Smooth slide rocker or 4-way Magnet D-Pad */}
          <div
            className="pointer-events-auto absolute bottom-3"
            style={{
              left: "max(0.75rem, env(safe-area-inset-left))",
              bottom: "max(0.65rem, env(safe-area-inset-bottom))",
            }}
          >
            {hud.form === "magnet" && hud.magnetAttached ? (
              <MagnetDPad onControl={onControl} noBlur={isMobile} />
            ) : (
              <SteerRocker onControl={onControl} noBlur={isMobile} />
            )}
          </div>

          {/* Right Thumb: Flip Side (when magnet) + Form Shift + Primary Jump/Flap/Launch */}
          <div
            className="pointer-events-auto absolute bottom-3 flex flex-col items-end gap-2"
            style={{
              right: "max(0.75rem, env(safe-area-inset-right))",
              bottom: "max(0.65rem, env(safe-area-inset-bottom))",
            }}
          >
            {hud.form === "magnet" && hud.magnetAttached && (
              <TouchActionButton
                label="⇄ FLIP"
                subLabel="Rod Side"
                ariaLabel="Switch side of magnet rod"
                tone="pink"
                noBlur={isMobile}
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
                noBlur={isMobile}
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
                noBlur={isMobile}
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
 * Tracks its own pointerId & keeps onControl in a ref so store re-renders never release held steering.
 */
function SteerRocker({
  onControl,
  noBlur = false,
}: {
  onControl: (control: TouchControl, active: boolean) => void;
  noBlur?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onControlRef = useRef(onControl);
  onControlRef.current = onControl;
  const activePointerIdRef = useRef<number | null>(null);
  const activeDirRef = useRef<"left" | "right" | null>(null);
  const [activeDir, setActiveDir] = useState<"left" | "right" | null>(null);

  const setDir = (next: "left" | "right" | null) => {
    const prev = activeDirRef.current;
    if (prev === next) return;
    if (prev) onControlRef.current(prev, false);
    if (next) {
      hapticPulse(5);
      onControlRef.current(next, true);
    }
    activeDirRef.current = next;
    setActiveDir(next);
  };

  useEffect(() => {
    return () => {
      if (activeDirRef.current) onControlRef.current(activeDirRef.current, false);
    };
  }, []);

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
        activePointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDir(pickDir(e.clientX));
      }}
      onPointerMove={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        setDir(pickDir(e.clientX));
      }}
      onPointerUp={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        activePointerIdRef.current = null;
        setDir(null);
      }}
      onPointerCancel={(e) => {
        if (activePointerIdRef.current !== e.pointerId) return;
        activePointerIdRef.current = null;
        setDir(null);
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none flex h-14 w-[9.5rem] overflow-hidden rounded-3xl bg-slate-950/75 shadow-xl ring-1 ring-white/35 ${
        noBlur ? "" : "backdrop-blur-md"
      } sm:h-16 sm:w-[10.5rem]`}
      role="group"
      aria-label="Steering rocker"
    >
      <div
        className={`flex flex-1 flex-col items-center justify-center border-r border-white/15 transition-colors ${
          activeDir === "left" ? "bg-amber-400/90 text-amber-950" : "text-white"
        }`}
      >
        <span className="text-lg font-black leading-none sm:text-xl">◀</span>
        <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider opacity-80">Back</span>
      </div>
      <div
        className={`flex flex-[1.15] flex-col items-center justify-center transition-colors ${
          activeDir === "right" ? "bg-emerald-400/90 text-emerald-950" : "text-white"
        }`}
      >
        <span className="text-lg font-black leading-none sm:text-xl">▶</span>
        <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-wider opacity-80">Drive</span>
      </div>
    </div>
  );
}

/**
 * Compact 4-way D-Pad displayed while attached to a magnet rail.
 */
function MagnetDPad({
  onControl,
  noBlur = false,
}: {
  onControl: (control: TouchControl, active: boolean) => void;
  noBlur?: boolean;
}) {
  const onControlRef = useRef(onControl);
  onControlRef.current = onControl;

  useEffect(() => {
    return () => {
      onControlRef.current("up", false);
      onControlRef.current("down", false);
      onControlRef.current("left", false);
      onControlRef.current("right", false);
    };
  }, []);

  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-3xl bg-slate-950/80 p-1.5 shadow-xl ring-1 ring-pink-400/45 ${
        noBlur ? "" : "backdrop-blur-md"
      }`}
    >
      <TouchHoldButton
        label="▲"
        ariaLabel="Climb up or switch to top of rail"
        tone="pink"
        compact
        noBlur={noBlur}
        onPress={(active) => onControlRef.current("up", active)}
      />
      <div className="flex gap-1">
        <TouchHoldButton
          label="◀"
          ariaLabel="Move left or switch to left side of rod"
          tone="pink"
          compact
          noBlur={noBlur}
          onPress={(active) => onControlRef.current("left", active)}
        />
        <TouchHoldButton
          label="▼"
          ariaLabel="Climb down or switch to bottom of rail"
          tone="pink"
          compact
          noBlur={noBlur}
          onPress={(active) => onControlRef.current("down", active)}
        />
        <TouchHoldButton
          label="▶"
          ariaLabel="Move right or switch to right side of rod"
          tone="pink"
          compact
          noBlur={noBlur}
          onPress={(active) => onControlRef.current("right", active)}
        />
      </div>
      <div className="text-[8px] font-extrabold uppercase tracking-wider text-pink-200/90">Rail &amp; Side</div>
    </div>
  );
}

function TouchHoldButton({
  label,
  ariaLabel,
  tone = "amber",
  large = false,
  compact = false,
  noBlur = false,
  onPress,
}: {
  label: string;
  ariaLabel: string;
  tone?: "amber" | "sky" | "pink";
  large?: boolean;
  compact?: boolean;
  noBlur?: boolean;
  onPress: (active: boolean) => void;
}) {
  const [pressed, setPressed] = useState(false);

  const toneClass =
    tone === "sky"
      ? pressed
        ? "bg-sky-400 text-slate-950 ring-sky-200"
        : "bg-sky-500/45 text-white ring-sky-300/60"
      : tone === "pink"
        ? pressed
          ? "bg-pink-400 text-slate-950 ring-pink-200"
          : "bg-slate-900/85 text-pink-100 ring-pink-400/55"
        : pressed
          ? "bg-amber-400 text-amber-950 ring-amber-200"
          : "bg-amber-400/35 text-amber-100 ring-amber-300/60";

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
      className={`touch-none select-none font-black tracking-wide shadow-xl ring-2 ${noBlur ? "" : "backdrop-blur-md"} transition-transform ${
        compact
          ? "flex h-10 w-11 items-center justify-center rounded-xl text-sm"
          : large
            ? "flex h-14 min-w-[5rem] items-center justify-center rounded-3xl px-4 text-sm sm:h-16 sm:min-w-[5.5rem]"
            : "flex h-13 min-w-[4.25rem] items-center justify-center rounded-2xl px-3 text-xs sm:h-14"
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
  noBlur = false,
  onTrigger,
}: {
  label: string;
  subLabel?: string;
  ariaLabel: string;
  tone?: "sky" | "pink" | "slate";
  dimmed?: boolean;
  noBlur?: boolean;
  onTrigger: () => void;
}) {
  const [pressed, setPressed] = useState(false);

  const toneClass =
    tone === "pink"
      ? "bg-pink-500/85 text-white ring-pink-200/80"
      : tone === "sky"
        ? "bg-sky-500/80 text-white ring-sky-200/80"
        : "bg-slate-950/75 text-white/85 ring-white/30";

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
      className={`touch-none select-none flex flex-col items-center justify-center rounded-2xl px-3 py-2 shadow-xl ring-2 ${noBlur ? "" : "backdrop-blur-md"} transition ${
        subLabel ? "min-h-[2.6rem] min-w-[4.75rem]" : "h-13 min-w-[4.25rem] sm:h-14 sm:min-w-[4.75rem]"
      } ${dimmed ? "opacity-55" : "opacity-100"} ${pressed ? "scale-95 brightness-110" : ""} ${toneClass}`}
    >
      <span className="text-xs font-black tracking-wide leading-none">{label}</span>
      {subLabel && <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider opacity-85">{subLabel}</span>}
    </button>
  );
}
