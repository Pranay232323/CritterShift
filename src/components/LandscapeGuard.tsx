import { tryLockLandscape } from "../utils/orientation";
import { useMobilePortrait } from "../utils/useTouchMode";

export default function LandscapeGuard() {
  const isMobilePortrait = useMobilePortrait();
  if (!isMobilePortrait) return null;

  return (
    <div className="touch-game-surface fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 text-center text-white">
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-amber-400/15 ring-2 ring-amber-300/50 shadow-[0_0_40px_rgba(251,191,36,0.2)]">
        <div className="relative h-14 w-9 rounded-xl border-2 border-amber-300 bg-slate-900 shadow-lg animate-[spin_2.4s_ease-in-out_infinite]">
          <div className="mx-auto mt-1.5 h-1 w-4 rounded-full bg-amber-300/70" />
          <div className="mx-auto mt-8 h-1.5 w-1.5 rounded-full bg-amber-300" />
        </div>
      </div>

      <span className="rounded-full bg-amber-400/20 px-3 py-1 text-[10px] font-black uppercase tracking-[0.25em] text-amber-300 ring-1 ring-amber-300/40">
        Landscape Required
      </span>
      <h2 className="mt-3 text-2xl font-black tracking-tight text-white">
        Rotate Your Phone Sideways
      </h2>
      <p className="mt-2 max-w-xs text-sm font-medium text-slate-300">
        CritterShift plays in <span className="font-bold text-amber-300">landscape mode</span> for full-width track visibility and two-thumb racing controls.
      </p>

      <button
        type="button"
        onClick={() => {
          void tryLockLandscape();
        }}
        className="mt-6 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-6 py-3.5 text-sm font-black text-amber-950 shadow-[0_4px_0_rgba(146,88,0,0.85)] ring-2 ring-amber-200 transition active:translate-y-1 active:shadow-none"
      >
        📱 Lock Fullscreen Landscape
      </button>
    </div>
  );
}
