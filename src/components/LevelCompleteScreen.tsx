import { useEffect, useState } from "react";
import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { getLevelById, getNextLevel, LEVELS } from "../game/levelData";
import { platformSdk } from "../game/platformSdk";
import { runWithMidgameAd, watchRewardedForEnergy } from "../game/portalActions";
import { useIsMobileDevice } from "../utils/useTouchMode";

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
  const isMobile = useIsMobileDevice();
  const [copied, setCopied] = useState(false);
  const [rewardBusy, setRewardBusy] = useState(false);
  const [bonusClaimed, setBonusClaimed] = useState(false);
  const showRewardButton = platformSdk.supportsAds();

  const level = stats ? getLevelById(stats.levelId) : null;
  const nextLevel = stats ? getNextLevel(stats.levelId) : null;
  const isFinalStage = Boolean(stats && nextLevel === null);
  const totalStars = LEVELS.reduce((acc, l) => acc + (save.worldStars[l.id] ?? 0), 0);

  useEffect(() => {
    if (!stats) return;
    const onKey = (e: KeyboardEvent) => {
      if (useGameStore.getState().adPlaying) return;
      if (e.code === "Enter" || e.code === "Space") {
        e.preventDefault();
        audio.play("click");
        if (nextLevel) void runWithMidgameAd(() => startGame(nextLevel.id));
        else void runWithMidgameAd(() => restart());
      } else if (e.code === "KeyR") {
        e.preventDefault();
        audio.play("click");
        void runWithMidgameAd(() => restart());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stats, nextLevel, startGame, restart]);

  if (!stats || !level) return null;

  const extraRewardAmount = Math.max(20, 10 + stats.newStars * 5 + stats.energy);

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

  // Compact 2-column mobile landscape Victory screen (zero vertical scroll!)
  if (isMobile) {
    return (
      <div className="touch-game-surface absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-2.5">
        <div className="grid w-full max-w-2xl grid-cols-12 items-center gap-3 rounded-3xl bg-slate-900 p-3.5 text-white shadow-2xl ring-2 ring-amber-300/60">
          <div className="col-span-7 flex flex-col justify-between text-left">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black leading-tight text-emerald-300">{level.name} Cleared!</h2>
                <p className="text-[11px] font-semibold text-slate-300">
                  {stats.newStars > 0 ? `+${stats.newStars * 5}⚡ Star + 10⚡ Clear!` : "+10⚡ Clear Bonus!"}
                </p>
              </div>
              <div className="flex gap-1 text-2xl">
                {[1, 2, 3].map((idx) => (
                  <span key={idx} className={idx <= stats.stars ? "text-amber-300" : "text-slate-700"}>
                    ★
                  </span>
                ))}
              </div>
            </div>

            {isFinalStage && (
              <div className="mt-1.5 rounded-full bg-gradient-to-r from-amber-300 to-orange-400 px-2.5 py-0.5 text-center text-[10px] font-black uppercase text-amber-950">
                🏆 All {LEVELS.length} Stages Conquered! · ★ {totalStars}/{LEVELS.length * 3}
              </div>
            )}

            <div className="mt-2 space-y-1 rounded-xl bg-white/5 p-2 text-[11px] ring-1 ring-white/10">
              <StarGoal met label="Finish the course" />
              <StarGoal met={stats.beatPar} label={`Beat Par Time (${formatTime(stats.parTimeMs)})`} />
              <StarGoal met={stats.collectedBonus} label="75%+ Energy or Hidden Crystal ✦" />
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              <Stat label="Time" value={formatTime(stats.timeMs)} highlight={stats.isNewBest} compact />
              <Stat label="Energy" value={`${stats.energy}/${stats.totalEnergy}`} compact />
              <Stat label="Crystal" value={`${stats.hidden}/${stats.totalHidden}`} compact />
              <Stat label="Best" value={stats.isNewBest ? "NEW!" : "—"} highlight={stats.isNewBest} compact />
            </div>
          </div>

          <div className="col-span-5 flex flex-col gap-1.5">
            {nextLevel && (
              <button
                onClick={() => {
                  audio.play("click");
                  void runWithMidgameAd(() => startGame(nextLevel.id));
                }}
                className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 py-2.5 text-sm font-black text-emerald-950 shadow-[0_3px_0_rgba(16,100,72,0.85)] active:translate-y-0.5 active:shadow-none"
              >
                ▶ Next: {nextLevel.name}
              </button>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  audio.play("click");
                  void runWithMidgameAd(() => restart());
                }}
                className="rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-2 text-xs font-extrabold text-amber-950"
              >
                ↻ Retry
              </button>
              <button
                onClick={() => {
                  audio.play("click");
                  void shareRun();
                }}
                className="rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-extrabold text-sky-200 ring-1 ring-sky-400/40"
              >
                {copied ? "✓ Copied" : "📋 Share"}
              </button>
            </div>
            {showRewardButton && (
              <button
                disabled={rewardBusy || bonusClaimed}
                onClick={async () => {
                  setRewardBusy(true);
                  const ok = await watchRewardedForEnergy(extraRewardAmount);
                  setRewardBusy(false);
                  if (ok) setBonusClaimed(true);
                }}
                className="rounded-xl bg-emerald-400/20 px-3 py-2 text-xs font-black text-emerald-200 ring-1 ring-emerald-400/45 disabled:opacity-55"
              >
                {bonusClaimed ? `✓ +${extraRewardAmount}⚡ Claimed!` : `📺 2× Bonus (+${extraRewardAmount}⚡)`}
              </button>
            )}
            <button
              onClick={() => {
                audio.play("click");
                openCustomize();
              }}
              className="rounded-xl bg-violet-500/20 px-3 py-2 text-xs font-bold text-violet-200 ring-1 ring-violet-400/35"
            >
              🎨 Garage &amp; Upgrades
            </button>
            <button
              onClick={() => {
                audio.play("click");
                goTitle();
              }}
              className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 ring-1 ring-white/20"
            >
              🏠 Home Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Original Desktop Victory Screen (unchanged!)
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-center text-white shadow-2xl ring-2 ring-amber-300/60">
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
                void runWithMidgameAd(() => startGame(nextLevel.id));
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
                void runWithMidgameAd(() => restart());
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
          {showRewardButton && (
            <button
              disabled={rewardBusy || bonusClaimed}
              onClick={async () => {
                setRewardBusy(true);
                const ok = await watchRewardedForEnergy(extraRewardAmount);
                setRewardBusy(false);
                if (ok) setBonusClaimed(true);
              }}
              className="rounded-xl bg-emerald-400/20 px-5 py-2.5 text-sm font-black text-emerald-200 ring-1 ring-emerald-400/45 transition hover:bg-emerald-400/30 disabled:opacity-55"
            >
              {bonusClaimed ? `✓ +${extraRewardAmount}⚡ Bonus Claimed!` : `📺 Watch Ad for +${extraRewardAmount}⚡ Bonus`}
            </button>
          )}
          <button
            onClick={() => {
              audio.play("click");
              openCustomize();
            }}
            className="rounded-xl bg-violet-500/20 px-5 py-2.5 text-sm font-bold text-violet-200 ring-1 ring-violet-400/35 transition hover:bg-violet-500/30 active:translate-y-1"
          >
            🎨 Garage &amp; Upgrades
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
    <div className="flex items-center gap-2 font-semibold">
      <span className={met ? "text-amber-300" : "text-slate-600"}>{met ? "★" : "☆"}</span>
      <span className={met ? "text-white" : "text-slate-400"}>{label}</span>
    </div>
  );
}

function Stat({
  label,
  value,
  highlight,
  compact = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`rounded-xl ${compact ? "p-1.5" : "p-2.5"} ring-1 ${highlight ? "bg-amber-400/20 ring-amber-300" : "bg-white/5 ring-white/10"}`}>
      <div className={`${compact ? "text-[9px]" : "text-[10px]"} font-bold uppercase tracking-wider text-slate-400`}>{label}</div>
      <div className={`${compact ? "text-xs" : "text-lg"} font-black tabular-nums ${highlight ? "text-amber-300" : "text-white"}`}>
        {value}
      </div>
    </div>
  );
}
