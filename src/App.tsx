import { useGameStore } from "./game/store";
import TitleScreen from "./components/TitleScreen";
import GameCanvas from "./components/GameCanvas";
import CustomizeScreen from "./components/CustomizeScreen";
import LandscapeGuard from "./components/LandscapeGuard";

export default function App() {
  const status = useGameStore((s) => s.status);
  const runToken = useGameStore((s) => s.runToken);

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
    </>
  );
}
