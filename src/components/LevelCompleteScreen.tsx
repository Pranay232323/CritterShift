import { useEffect, useState } from "react";
import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { getLevelById, getNextLevel, LEVELS } from "../game/levelData";

function formatTime(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = (totalSec % 60).toFixed(2).padStart(5, "0");
  return `${m}:${s}`;
}

export default function LevelCompleteScreen() {
  const stats = useGameStore((s) => s.lastRunStats);
  const save = useGameStore((s) => s.save);
  const restart = useGameStore((s) => s.restart);
  const goTitle = useGameStore((s) => s.goTitle);
  const openCustomize = useGameStore((s) => s.openCustomize);
  const startGame = useGameStore((s) => s.startGame);
  const [copied, setCopied] = useState(false);

  const level = stats ? getLevelById(stats.levelId) : null;
  const nextLevel = stats ? getNextLevel(stats.levelId) : null;
  const isFinalStage = Boolean(stats && nextLevel === null);
  const totalStars = LEVELS.reduce((acc, l) => acc + (save.worldStars[l.id] ?? 0), 0);

  useEffect(() => {
    if (!stats) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        audio.play("click");
        if (nextLevel) startGame(nextLevel.id);
        else restart();
      } else if (e.code === "KeyR") {
        e.preventDefault();
        audio.play("click");
        restart();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stats, nextLevel, startGame, restart]);

  if (!stats || !level) return null;

  const shareRun = async () => {
    const starText = "★".repeat(stats.stars) + "☆".repeat(3 - stats.stars);
    const text = `I cleared ${level.name} in ${formatTime(stats.timeMs)} (${starText}) · ${stats.energy}/${stats.totalEnergy}⚡ on CritterShift: Wildwheel Worlds!`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-md sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-slate-900 p-5 text-center text-white shadow-2xl ring-2 ring-amber-300/60 sm:p-6">
        {isFinalStage && (
          <div className="mb-2 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-amber-950">
            🏆 All {LEVELS.length} Stages Conquered! · ★ {totalStars}/{LEVELS.length * 3}
          </div>
        )}
        <div className="mb-1 flex justify-center gap-2 text-4xl">
          {[1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={idx <= stats.stars ? "text-amber-300 drop-shadow-[0_0_10px_rgba(252,211,77,0.6)]" : "text-slate-700"}
            >
              ★
            </span>
          ))}
        </div>
        <h2 className="mb-1 text-2xl font-black text-emerald-300 sm:text-3xl">{level.name} Cleared!</h2>
        <p className="mb-3 text-xs font-semibold text-slate-300">
          {stats.newStars > 0 ? `+${stats.newStars * 5}⚡ Star Bonus + 10⚡ Clear Bonus!` : "+10⚡ Clear Bonus!"}
        </p>

        <div className="mb-3 space-y-1.5 rounded-2xl bg-white/5 p-3 text-left text-xs ring-1 ring-white/10">
          <StarGoal met label="Finish the course" />
          <StarGoal met={stats.beatPar} label={`Beat Par Time (${formatTime(stats.parTimeMs)})`} />
          <StarGoal met={stats.collectedBonus} label="Collect 75%+ Energy or Hidden Crystal ✦" />
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2.5 text-left">
          <Stat label="Time" value={formatTime(stats.timeMs)} highlight={stats.isNewBest} />
          <Stat label="Energy" value={`${stats.energy}/${stats.totalEnergy} ⚡`} />
          <Stat label="Hidden Found" value={`${stats.hidden}/${stats.totalHidden} ✦`} />
          <Stat label="New Best" value={stats.isNewBest ? "YES!" : "—"} highlight={stats.isNewBest} />
        </div>

        <div className="flex flex-col gap-2">
          {nextLevel && (
            <button
              onClick={() => {
                audio.play("click");
                startGame(nextLevel.id);
              }}
              className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-5 py-3 text-lg font-black text-emerald-950 shadow-[0_4px_0_rgba(16,100,72,0.85)] transition active:translate-y-1 active:shadow-none"
            >
              ▶ Next: {nextLevel.name}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                audio.play("click");
                restart();
              }}
              className="rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2.5 text-base font-extrabold text-amber-950 shadow-[0_3px_0_rgba(146,88,0,0.85)] transition active:translate-y-1 active:shadow-none"
            >
              ↻ Retry (R)
            </button>
            <button
              onClick={() => {
                audio.play("click");
                void shareRun();
              }}
              className="rounded-xl bg-sky-500/20 px-4 py-2.5 text-sm font-extrabold text-sky-200 ring-1 ring-sky-400/40 transition hover:bg-sky-500/30 active:translate-y-1"
            >
              {copied ? "✓ Copied!" : "📋 Share"}
            </button>
          </div>
          <button
            onClick={() => {
              audio.play("click");
              openCustomize();
            }}
            className="rounded-xl bg-violet-500/20 px-5 py-2.5 text-sm font-bold text-violet-200 ring-1 ring-violet-400/35 transition hover:bg-violet-500/30 active:translate-y-1"
          >
            🎨 Garage & Upgrades
          </button>
          <button
            onClick={() => {
              audio.play("click");
              goTitle();
            }}
            className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-slate-200 ring-1 ring-white/20 transition hover:bg-white/20 active:translate-y-1"
          >
            🏠 Home Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

function StarGoal({ met, label }: { met: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={met ? "font-black text-amber-300" : "font-black text-slate-600"}>★</span>
      <span className={met ? "font-bold text-white" : "font-medium text-slate-400"}>{label}</span>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl p-2.5 ${highlight ? "bg-amber-400/20 ring-1 ring-amber-300/50" : "bg-white/5 ring-1 ring-white/10"}`}>
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      <div className={`text-lg font-extrabold ${highlight ? "text-amber-300" : "text-white"}`}>{value}</div>
    </div>
  );
}
