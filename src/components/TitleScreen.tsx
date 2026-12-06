import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { FIRST_LEVEL_ID, LEVELS } from "../game/levelData";
import { getVehicle, VEHICLES } from "../game/vehicles";
import { COLOR_SCHEMES, getColorScheme } from "../game/colorSchemes";
import { drawShiftling } from "../game/engine/drawShiftling";
import { tryLockLandscape } from "../utils/orientation";
import { useShowTouchControls } from "../utils/useTouchMode";
import type { MovementForm } from "../game/types";

const CHAPTERS = [
  { id: "all", label: "All (50)", start: 0, end: 50 },
  { id: "ch1", label: "Ch.1 (1–10)", start: 0, end: 10 },
  { id: "ch2", label: "Ch.2 (11–20)", start: 10, end: 20 },
  { id: "ch3", label: "Ch.3 (21–30)", start: 20, end: 30 },
  { id: "ch4", label: "Ch.4 (31–40)", start: 30, end: 40 },
  { id: "ch5", label: "Ch.5 (41–50)", start: 40, end: 50 },
] as const;

const CHAPTER_NAMES = [
  "Awakening Worlds",
  "Wildwheel Frontier",
  "Skyway & Canyon Trials",
  "Turbo & Magnet Masters",
  "Apex Grand Prix",
];

const BIOME_BADGE: Record<string, { label: string; color: string }> = {
  garden: { label: "GARDEN", color: "bg-emerald-500/25 text-emerald-200 ring-emerald-400/40" },
  hollow: { label: "HOLLOW", color: "bg-pink-500/25 text-pink-200 ring-pink-400/40" },
  canopy: { label: "CANOPY", color: "bg-teal-500/25 text-teal-200 ring-teal-400/40" },
  desert: { label: "DESERT", color: "bg-amber-500/25 text-amber-200 ring-amber-400/40" },
  alpine: { label: "ALPINE", color: "bg-sky-500/25 text-sky-200 ring-sky-400/40" },
};

export default function TitleScreen() {
  const startGame = useGameStore((s) => s.startGame);
  const openCustomize = useGameStore((s) => s.openCustomize);
  const save = useGameStore((s) => s.save);
  const selectedLevelId = useGameStore((s) => s.selectedLevelId);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const selectLevel = useGameStore((s) => s.selectLevel);
  const toggleUnlockAllWorlds = useGameStore((s) => s.toggleUnlockAllWorlds);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleMusicMute = useGameStore((s) => s.toggleMusicMute);
  const cycleTouchControls = useGameStore((s) => s.cycleTouchControls);
  const showTouch = useShowTouchControls(save.touchControls);

  const [showWorldMap, setShowWorldMap] = useState(false);
  const [chapterTab, setChapterTab] = useState<(typeof CHAPTERS)[number]["id"]>("all");
  const [previewForm, setPreviewForm] = useState<MovementForm>("roll");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const swipeStartX = useRef<number | null>(null);

  const selectedIndex = Math.max(0, LEVELS.findIndex((level) => level.id === selectedLevelId));
  const selectedLevel = LEVELS[selectedIndex] ?? LEVELS[0];
  const levelBestMs =
    save.bestTimes[selectedLevel.id] ??
    (selectedLevel.id === FIRST_LEVEL_ID ? save.bestTimeMs : null);
  const bestTime = levelBestMs !== null ? formatTime(levelBestMs) : "—";
  const stars = save.worldStars[selectedLevel.id] ?? 0;
  const totalStars = LEVELS.reduce((acc, l) => acc + (save.worldStars[l.id] ?? 0), 0);
  const clearedCount = LEVELS.filter((l) => (save.worldStars[l.id] ?? 0) > 0).length;
  const chapterIdx = Math.min(4, Math.floor(selectedIndex / 10));
  const difficulty = Math.min(5, Math.floor(selectedIndex / 10) + 1);

  const activeVehicle = getVehicle(selectedVehicleId);
  const activeColor = getColorScheme(save.selectedColor);

  // Check if player can afford any new upgrade, color, or ride for Garage badge
  const minUpgradeCost = Math.min(
    ...[save.vehicleUpgrades.engine, save.vehicleUpgrades.suspension, save.vehicleUpgrades.jump]
      .filter((lvl) => lvl < 5)
      .map((lvl) => 15 + lvl * 12),
    Infinity
  );
  const canAffordNew =
    save.totalEnergyBanked >= minUpgradeCost ||
    VEHICLES.some((v) => !save.unlockedVehicleIds.includes(v.id) && save.totalEnergyBanked >= v.cost) ||
    COLOR_SCHEMES.some((c) => !save.unlockedColors.includes(c.id) && save.totalEnergyBanked >= c.cost);

  const isUnlocked = (id: string) => save.unlockAllWorlds || save.unlockedLevelIds.includes(id);

  const stepWorld = (delta: number) => {
    for (let step = 1; step <= LEVELS.length; step++) {
      const probe = LEVELS[(selectedIndex + delta * step + LEVELS.length * 4) % LEVELS.length];
      if (probe && isUnlocked(probe.id)) {
        audio.play("click");
        selectLevel(probe.id);
        return;
      }
    }
  };

  // Live vehicle turntable canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const t0 = performance.now();
    const render = (now: number) => {
      const t = (now - t0) / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = 340;
      const h = 148;
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Selected biome sky + rolling track strip
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, selectedLevel.background.skyTop);
      sky.addColorStop(0.7, selectedLevel.background.skyMiddle);
      sky.addColorStop(1, selectedLevel.background.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Subtle moving ground track
      ctx.fillStyle = selectedLevel.groundTop;
      ctx.fillRect(0, 114, w, 8);
      ctx.fillStyle = selectedLevel.groundBottom;
      ctx.fillRect(0, 122, w, 26);
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      const dashOffset = (t * 140) % 48;
      for (let gx = -dashOffset; gx < w + 48; gx += 48) {
        ctx.fillRect(gx, 116, 20, 3);
      }

      const wheelOffsetX = Math.round(activeVehicle.bodyWidth * 0.38);
      const wheelOffsetY = Math.round(activeVehicle.bodyHeight * 0.52);
      const cx = w / 2;
      const bob = previewForm === "glide" ? Math.sin(t * 3.2) * 7 - 16 : previewForm === "magnet" ? -12 : Math.sin(t * 9) * 0.8;
      const cy = 114 - activeVehicle.wheelRadius - wheelOffsetY + bob;
      const spin = previewForm === "roll" ? t * 7.5 : t * 2;

      drawShiftling(
        ctx,
        cx,
        cy,
        activeColor,
        {
          form: previewForm,
          vehicleId: activeVehicle.id,
          wheelRadius: activeVehicle.wheelRadius,
          angle: previewForm === "glide" ? Math.sin(t * 2.2) * 0.08 : 0,
          facing: 1,
          squash: 0,
          wingT: previewForm === "glide" ? 1 : 0,
          magnetGlow: previewForm === "magnet" ? 0.9 : 0,
          eyeBlink: Math.floor(t * 2) % 9 === 0,
          transformFlash: 0,
          grounded: previewForm === "roll",
          airTime: previewForm === "glide" ? 0.5 : 0,
          timeSec: t,
          celebrating: false,
        },
        { x: cx - wheelOffsetX, y: cy + wheelOffsetY, angle: spin },
        { x: cx + wheelOffsetX, y: cy + wheelOffsetY, angle: spin }
      );

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [activeVehicle, activeColor, previewForm, selectedLevel]);

  // Keyboard navigation on Home Screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showWorldMap) {
        if (e.code === "Escape") setShowWorldMap(false);
        return;
      }
      if (e.code === "Enter") {
        e.preventDefault();
        audio.resume();
        audio.play("click");
        startGame();
      } else if (e.code === "ArrowLeft") {
        stepWorld(-1);
      } else if (e.code === "ArrowRight") {
        stepWorld(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const activeChapter = CHAPTERS.find((c) => c.id === chapterTab) ?? CHAPTERS[0];
  const filteredLevels = LEVELS.slice(activeChapter.start, activeChapter.end).map((lvl, idx) => ({
    level: lvl,
    worldIdx: activeChapter.start + idx,
  }));
  const biomeBadge = BIOME_BADGE[selectedLevel.background.scenery] ?? BIOME_BADGE.garden;

  return (
    <div
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden bg-cover bg-center px-3 py-3 sm:px-6 sm:py-5"
      style={{
        backgroundImage: "url(/images/title-hero.jpg)",
        paddingTop: "max(0.75rem, env(safe-area-inset-top))",
        paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
      }}
    >
      {/* Atmospheric racing vignette */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/40 to-slate-950/85" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_center,rgba(251,191,36,0.14),transparent_55%)]" />

      {/* TOP HUD BAR */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-2 [@media(max-height:480px)]:hidden">
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-950">
                50 WORLDS
              </span>
              <span className="text-[11px] font-bold tracking-[0.25em] text-white/75">WILDWHEEL CHAMPIONSHIP</span>
            </div>
            <h1 className="text-2xl font-black italic tracking-tight text-white drop-shadow-[0_3px_0_rgba(0,0,0,0.45)] sm:text-3xl lg:text-4xl">
              CRITTER<span className="text-amber-300">SHIFT</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-2xl bg-slate-950/70 px-3.5 py-2 text-xs font-extrabold text-amber-300 ring-1 ring-white/20 backdrop-blur-md">
            <span>★</span>
            <span className="tabular-nums">{totalStars}</span>
            <span className="text-white/50">/ {LEVELS.length * 3}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-2xl bg-slate-950/70 px-3.5 py-2 text-xs font-extrabold text-white ring-1 ring-white/20 backdrop-blur-md">
            <span className="text-amber-300">⚡</span>
            <span className="tabular-nums">{save.totalEnergyBanked}</span>
          </div>
          <button
            onClick={() => {
              toggleMute();
              audio.setMuted(!save.muted);
            }}
            className="rounded-2xl bg-slate-950/70 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-900"
            title="Toggle Sound Effects"
          >
            {save.muted ? "🔇 SFX" : "🔊 SFX"}
          </button>
          <button
            onClick={() => {
              toggleMusicMute();
              audio.setMusicMuted(!save.musicMuted);
            }}
            className="rounded-2xl bg-slate-950/70 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-900"
            title="Toggle Music"
          >
            {save.musicMuted ? "🎵 Off" : "🎵 On"}
          </button>
          <button
            onClick={() => {
              audio.resume();
              audio.play("click");
              cycleTouchControls();
            }}
            className="rounded-2xl bg-slate-950/70 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-slate-900"
            title="Touch On-Screen Controls"
          >
            🎮 {save.touchControls.toUpperCase()}
          </button>
        </div>
      </header>

      {/* CENTER RACING LOBBY */}
      <main className="relative z-10 mx-auto my-2 grid w-full max-w-5xl grid-cols-1 items-stretch gap-3 sm:my-4 sm:gap-4 md:grid-cols-12 [@media(orientation:landscape)]:grid-cols-12">
        {/* LEFT: Live Vehicle Turntable & Garage Card */}
        <section className="flex flex-col justify-between rounded-3xl bg-slate-950/75 p-3.5 text-white shadow-2xl ring-1 ring-white/20 backdrop-blur-md md:col-span-6 [@media(orientation:landscape)]:col-span-6 sm:p-4">
          <div className="mb-2 flex items-center justify-between sm:mb-3">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-sky-300">
                Active Machine
              </span>
              <h2 className="text-lg font-black leading-tight sm:text-xl">{activeVehicle.name}</h2>
            </div>
            <div className="flex gap-1">
              {(["roll", "glide", "magnet"] as MovementForm[]).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    audio.play("click");
                    setPreviewForm(f);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition ${
                    previewForm === f
                      ? "bg-amber-400 text-amber-950"
                      : "bg-white/10 text-white/75 hover:bg-white/20"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="h-[148px] w-full max-w-[340px] rounded-2xl ring-2 ring-white/20 [@media(max-height:480px)]:h-[104px]"
            />
          </div>

          {/* Mini Upgrade Telemetry */}
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center sm:mt-3">
            <UpgradePip label="Engine" level={save.vehicleUpgrades.engine} />
            <UpgradePip label="Susp." level={save.vehicleUpgrades.suspension} />
            <UpgradePip label="Springs" level={save.vehicleUpgrades.jump} />
          </div>

          <button
            onClick={() => {
              audio.play("click");
              openCustomize();
            }}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-[0.98] sm:mt-3 sm:px-5 sm:py-3 sm:text-sm"
          >
            <span>🎨 Garage & Upgrades</span>
            {canAffordNew && (
              <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-emerald-950">
                READY
              </span>
            )}
          </button>
        </section>

        {/* RIGHT: Track Event Card & Race CTA */}
        <section
          onTouchStart={(e) => {
            swipeStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (swipeStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? swipeStartX.current;
            const dx = endX - swipeStartX.current;
            swipeStartX.current = null;
            if (Math.abs(dx) > 48) stepWorld(dx < 0 ? 1 : -1);
          }}
          className="flex flex-col justify-between rounded-3xl bg-slate-950/80 p-3.5 text-white shadow-2xl ring-1 ring-white/20 backdrop-blur-md md:col-span-6 [@media(orientation:landscape)]:col-span-6 sm:p-4"
        >
          <div>
            {/* Biome Gradient Track Header */}
            <div
              className="relative overflow-hidden rounded-2xl p-3 ring-1 ring-white/20 sm:p-4"
              style={{
                background: `linear-gradient(135deg, ${selectedLevel.background.skyTop}, ${selectedLevel.background.nearHills} 65%, ${selectedLevel.groundBottom})`,
              }}
            >
              <div className="absolute inset-0 bg-slate-950/35" />
              <div className="relative flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
                      Stage {String(selectedIndex + 1).padStart(2, "0")} / {LEVELS.length}
                    </span>
                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-black ring-1 ${biomeBadge.color}`}>
                      {biomeBadge.label}
                    </span>
                  </div>
                  <h2 className="mt-1 text-xl font-black tracking-tight text-white drop-shadow sm:mt-1.5 sm:text-2xl">
                    {selectedLevel.name}
                  </h2>
                  <p className="text-[11px] font-bold text-white/85">
                    Ch.{chapterIdx + 1} · {CHAPTER_NAMES[chapterIdx]}
                  </p>
                </div>

                {/* Star Medals */}
                <div className="rounded-xl bg-black/50 px-2.5 py-1.5 text-center ring-1 ring-white/20">
                  <div className="text-base leading-none text-amber-300">
                    {"★".repeat(stars)}
                    <span className="text-white/25">{"★".repeat(3 - stars)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-0.5" title={`Difficulty ${difficulty}/5`}>
                    {[1, 2, 3, 4, 5].map((d) => (
                      <span
                        key={d}
                        className={`h-1.5 w-2.5 rounded-sm ${d <= difficulty ? "bg-rose-400" : "bg-white/20"}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-2 min-h-6 text-xs font-medium text-white/80 sm:mt-3 sm:min-h-8 [@media(max-height:460px)]:hidden">{selectedLevel.subtitle}</p>

            {/* Telemetry Row */}
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-white/8 p-2 ring-1 ring-white/10">
                <div className="text-[9px] font-bold uppercase tracking-widest text-white/55">Distance</div>
                <div className="text-sm font-black text-white">{selectedLevel.journeyDistanceKm ?? 50} km</div>
              </div>
              <div className="rounded-xl bg-white/8 p-2 ring-1 ring-white/10">
                <div className="text-[9px] font-bold uppercase tracking-widest text-white/55">Best Time</div>
                <div className="font-mono text-sm font-black text-amber-300">{bestTime}</div>
              </div>
              <div className="rounded-xl bg-white/8 p-2 ring-1 ring-white/10">
                <div className="text-[9px] font-bold uppercase tracking-widest text-white/55">Par Time</div>
                <div className="font-mono text-sm font-black text-emerald-300">
                  {selectedLevel.parTimeMs ? formatTime(selectedLevel.parTimeMs) : "—"}
                </div>
              </div>
            </div>

            {/* Stage Switcher Bar */}
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => stepWorld(-1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 text-lg font-black ring-1 ring-white/20 transition hover:bg-white/25 active:scale-95"
                aria-label="Previous Stage"
              >
                ‹
              </button>
              <button
                onClick={() => {
                  audio.play("click");
                  setShowWorldMap(true);
                }}
                className="flex-1 rounded-xl bg-white/12 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white ring-1 ring-white/25 transition hover:bg-white/20"
              >
                🗺 All {LEVELS.length} Stages ({clearedCount}/{LEVELS.length} Cleared)
              </button>
              <button
                onClick={() => stepWorld(1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/12 text-lg font-black ring-1 ring-white/20 transition hover:bg-white/25 active:scale-95"
                aria-label="Next Stage"
              >
                ›
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              audio.resume();
              audio.play("click");
              if (showTouch) void tryLockLandscape();
              startGame();
            }}
            className="mt-3 w-full rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-6 py-3 text-lg font-black italic tracking-wide text-amber-950 shadow-[0_5px_0_rgba(146,88,0,0.85)] ring-2 ring-amber-200 transition hover:brightness-105 active:translate-y-1 active:shadow-[0_2px_0_rgba(146,88,0,0.85)] sm:mt-4 sm:py-4 sm:text-xl lg:text-2xl"
          >
            ▶ RACE STAGE {selectedIndex + 1}
          </button>
        </section>
      </main>

      {/* BOTTOM CONTROLS BAR */}
      <footer className="relative z-10 mx-auto w-full max-w-5xl rounded-2xl bg-slate-950/65 px-4 py-2 text-white ring-1 ring-white/15 backdrop-blur-md [@media(max-height:450px)]:hidden sm:py-2.5">
        {showTouch ? (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
            <Control keys="◀ ▶ Slide" desc="Drive & Air Flip" />
            <Control keys="JUMP / FLAP" desc="Jump & Glide Lift" />
            <Control keys="WINGS / MAGNET" desc="Transform" />
            <Control keys="D-Pad + FLIP" desc="Rail Route & Rod Side" />
            <Control keys="Swipe Track" desc="Change Stage" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs">
            <Control keys="A / D" desc="Drive & Air Flip" />
            <Control keys="Space" desc="Jump / Wing Flap" />
            <Control keys="Q" desc="Wings / Magnet" />
            <Control keys="W / S" desc="Rail Up/Down & Top/Bottom" />
            <Control keys="E / Shift" desc="Flip Magnet Rod Side" />
            <Control keys="R" desc="Recover" />
          </div>
        )}
      </footer>

      {/* ALL 50 STAGES MODAL */}
      {showWorldMap && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-3xl bg-slate-900 p-4 text-white shadow-2xl ring-2 ring-white/20 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-black sm:text-2xl">Championship Track Select</h2>
                <p className="text-xs text-slate-400">
                  {LEVELS.length} Stages · ★ {totalStars}/{LEVELS.length * 3} Stars Earned
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    audio.play("click");
                    toggleUnlockAllWorlds();
                  }}
                  className={`rounded-xl px-3 py-2 text-xs font-bold ring-1 transition ${
                    save.unlockAllWorlds
                      ? "bg-emerald-500/25 text-emerald-300 ring-emerald-400/50"
                      : "bg-white/10 text-slate-300 ring-white/20 hover:bg-white/20"
                  }`}
                >
                  {save.unlockAllWorlds ? "🔓 Free Play: ON" : "🔒 Free Play: OFF"}
                </button>
                <button
                  onClick={() => {
                    audio.play("click");
                    setShowWorldMap(false);
                  }}
                  className="rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white ring-1 ring-white/25 hover:bg-white/25"
                >
                  ✕ Close
                </button>
              </div>
            </div>

            {/* Chapter Tabs */}
            <div className="mb-3 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              {CHAPTERS.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => {
                    audio.play("click");
                    setChapterTab(ch.id);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    chapterTab === ch.id
                      ? "bg-amber-400 text-amber-950"
                      : "bg-slate-800 text-slate-300 ring-1 ring-white/10 hover:bg-slate-700"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-5">
              {filteredLevels.map(({ level, worldIdx }) => {
                const unlocked = isUnlocked(level.id);
                const selected = selectedLevelId === level.id;
                const wStars = save.worldStars[level.id] ?? 0;
                const wBest = save.bestTimes[level.id] ?? (level.id === FIRST_LEVEL_ID ? save.bestTimeMs : null);
                const badge = BIOME_BADGE[level.background.scenery] ?? BIOME_BADGE.garden;
                return (
                  <button
                    key={level.id}
                    disabled={!unlocked}
                    onClick={() => {
                      audio.play("click");
                      selectLevel(level.id);
                      setShowWorldMap(false);
                    }}
                    className={`flex flex-col justify-between rounded-2xl p-2.5 text-left ring-1 transition ${
                      selected
                        ? "bg-amber-300 text-amber-950 ring-amber-100"
                        : unlocked
                          ? "bg-slate-800/90 text-white ring-white/15 hover:bg-slate-700"
                          : "cursor-not-allowed bg-slate-800/35 text-slate-500 ring-white/5"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                        <span>{unlocked ? `#${worldIdx + 1}` : "🔒"}</span>
                        <span className={selected ? "text-amber-900" : "text-amber-300"}>
                          {"★".repeat(wStars)}
                          <span className="opacity-25">{"★".repeat(3 - wStars)}</span>
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-black leading-snug">{level.name}</div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[9px] font-bold opacity-80">
                      <span className={`rounded px-1.5 py-0.5 ${selected ? "bg-black/15 text-amber-950" : badge.color}`}>
                        {badge.label}
                      </span>
                      <span className="font-mono">{wBest !== null ? formatTime(wBest) : "—"}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function UpgradePip({ label, level }: { label: string; level: number }) {
  return (
    <div className="rounded-xl bg-white/8 px-2 py-1.5 ring-1 ring-white/10">
      <div className="text-[9px] font-bold uppercase tracking-wider text-white/60">{label}</div>
      <div className="mt-1 flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={`h-1.5 w-2.5 rounded-full ${i <= level ? "bg-emerald-400" : "bg-white/20"}`}
          />
        ))}
      </div>
    </div>
  );
}

function Control({ keys, desc }: { keys: string; desc: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200">{keys}</span>
      <span className="text-white/80">{desc}</span>
    </div>
  );
}

function formatTime(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = (totalSec % 60).toFixed(2).padStart(5, "0");
  return `${m}:${s}`;
}
