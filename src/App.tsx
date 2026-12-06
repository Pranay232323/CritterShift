import { useEffect } from "react";
import { useGameStore } from "./game/store";
import { platformSdk } from "./game/platformSdk";
import { useMobilePortrait } from "./utils/useTouchMode";
import TitleScreen from "./components/TitleScreen";
import GameCanvas from "./components/GameCanvas";
import CustomizeScreen from "./components/CustomizeScreen";
import LandscapeGuard from "./components/LandscapeGuard";

export default function App() {
  const status = useGameStore((s) => s.status);
  const runToken = useGameStore((s) => s.runToken);
  const adPlaying = useGameStore((s) => s.adPlaying);
  const isMobilePortrait = useMobilePortrait();

  useEffect(() => {
    platformSdk.setGameplayActive(status === "playing" && !adPlaying && !isMobilePortrait);
  }, [status, adPlaying, isMobilePortrait]);

  return (
    <>
      {status === "customize" ? (
        <CustomizeScreen />
      ) : status === "playing" || status === "paused" || status === "complete" ? (
        <GameCanvas key={runToken} />
      ) : (
        <TitleScreen />
      )}
      <LandscapeGuard />
      {adPlaying && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 text-sm font-bold text-white/85"
          onPointerDown={(e) => e.stopPropagation()}
        >
          Ad in progress...
        </div>
      )}
    </>
  );
}
