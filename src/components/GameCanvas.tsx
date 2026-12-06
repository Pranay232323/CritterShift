import { useCallback, useEffect, useRef } from "react";
import { CritterShiftGame } from "../game/engine/CritterShiftGame";
import { getColorScheme } from "../game/colorSchemes";
import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { useIsMobileDevice, useShowTouchControls, useMobilePortrait } from "../utils/useTouchMode";
import HUD from "./HUD";
import PauseMenu from "./PauseMenu";
import LevelCompleteScreen from "./LevelCompleteScreen";
import { getLevelById, LEVELS } from "../game/levelData";
import { getVehicle } from "../game/vehicles";

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<CritterShiftGame | null>(null);

  const status = useGameStore((s) => s.status);
  const setStatus = useGameStore((s) => s.setStatus);
  const updateHud = useGameStore((s) => s.updateHud);
  const completeLevel = useGameStore((s) => s.completeLevel);
  const bankEnergy = useGameStore((s) => s.bankEnergy);
  const bankBonusEnergy = useGameStore((s) => s.bankBonusEnergy);
  const save = useGameStore((s) => s.save);
  const selectedLevelId = useGameStore((s) => s.selectedLevelId);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const restart = useGameStore((s) => s.restart);
  const adPlaying = useGameStore((s) => s.adPlaying);
  const isMobile = useIsMobileDevice();
  const showTouch = useShowTouchControls(save.touchControls);
  const isMobilePortrait = useMobilePortrait();

  const handleControl = useCallback((control: "left" | "right" | "up" | "down" | "jump", active: boolean) => {
    gameRef.current?.setControl(control, active);
  }, []);

  const handleAction = useCallback((action: "form" | "flip" | "recover") => {
    gameRef.current?.triggerAction(action);
  }, []);

  // Mount / unmount the physics + render engine exactly once per run.
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    audio.setMuted(save.muted);
    audio.setMusicMuted(save.musicMuted);
    const game = new CritterShiftGame(
      canvas,
      getColorScheme(save.selectedColor),
      getLevelById(selectedLevelId),
      getVehicle(selectedVehicleId),
      save.vehicleUpgrades,
      {
        onHud: (hud) => updateHud(hud),
        onComplete: (stats) => {
          completeLevel(stats);
        },
        onEnergyCollected: bankEnergy,
        onBonusEnergy: bankBonusEnergy,
      },
      save.ghostRuns?.[selectedLevelId] ?? []
    );
    gameRef.current = game;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const maxDpr = isMobile ? 1.25 : 2;
      game.resize(rect.width, rect.height, Math.min(maxDpr, window.devicePixelRatio || 1));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    game.start();

    return () => {
      ro.disconnect();
      game.destroy();
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the engine's pause state in sync with UI status, ads & mobile portrait orientation.
  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    if (status === "paused" || isMobilePortrait || adPlaying) game.pause();
    else if (status === "playing") game.resume();
  }, [status, isMobilePortrait, adPlaying]);

  useEffect(() => {
    audio.setMuted(save.muted);
    audio.setMusicMuted(save.musicMuted);
    if (status === "playing") audio.setMusicPlaying(true);
    else audio.setMusicPlaying(false);
  }, [status, save.muted, save.musicMuted]);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    game.setTouchHintsEnabled(showTouch);
    game.setFastMobile(isMobile);
  }, [showTouch, isMobile]);

  // Escape toggles pause; tab hide / iframe blur auto-pauses and suspends audio cleanly.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape" || useGameStore.getState().adPlaying) return;
      const current = useGameStore.getState().status;
      if (current === "playing") setStatus("paused");
      else if (current === "paused") setStatus("playing");
    };
    const onVisibility = () => {
      if (document.hidden) {
        audio.suspend();
        if (useGameStore.getState().status === "playing") setStatus("paused");
      }
    };
    const onWindowBlur = () => {
      gameRef.current?.clearInputs();
      if (useGameStore.getState().status === "playing") setStatus("paused");
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [setStatus]);

  const activeLevel = getLevelById(selectedLevelId);
  const worldNumber = Math.max(1, LEVELS.findIndex((l) => l.id === activeLevel.id) + 1);

  return (
    <div
      ref={containerRef}
      onPointerDown={() => {
        window.focus?.();
        audio.resume();
      }}
      className="touch-game-surface relative h-[100dvh] w-full overflow-hidden bg-sky-200"
    >
      <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      <HUD
        onPause={() => setStatus("paused")}
        levelName={activeLevel.name}
        levelSubtitle={activeLevel.subtitle}
        worldNumber={worldNumber}
        showTouch={showTouch}
        isMobile={isMobile}
        onControl={handleControl}
        onAction={handleAction}
      />
      {status === "paused" && (
        <PauseMenu
          onResume={() => setStatus("playing")}
          onRestart={() => {
            setStatus("playing");
            restart();
          }}
        />
      )}
      {status === "complete" && <LevelCompleteScreen />}
    </div>
  );
}
