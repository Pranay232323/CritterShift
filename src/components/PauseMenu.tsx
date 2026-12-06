import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";

export default function PauseMenu({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  const goTitle = useGameStore((s) => s.goTitle);
  const save = useGameStore((s) => s.save);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleMusicMute = useGameStore((s) => s.toggleMusicMute);
  const cycleTouchControls = useGameStore((s) => s.cycleTouchControls);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="max-h-[92dvh] w-full max-w-xs overflow-y-auto rounded-3xl bg-slate-900 p-5 text-center text-white shadow-2xl ring-2 ring-white/20 sm:p-6">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-300">Race Paused</div>
        <h2 className="mb-4 mt-1 text-2xl font-black tracking-wide sm:mb-5">PAUSED</h2>
        <div className="flex flex-col gap-2.5 sm:gap-3">
          <MenuButton
            label="▶ Resume Race"
            onClick={() => {
              audio.play("click");
              onResume();
            }}
            primary
          />
          <MenuButton
            label="↻ Restart Stage"
            onClick={() => {
              audio.play("click");
              onRestart();
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <MenuButton
              label={save.muted ? "🔇 SFX Off" : "🔊 SFX On"}
              onClick={() => {
                toggleMute();
                audio.setMuted(!save.muted);
              }}
            />
            <MenuButton
              label={save.musicMuted ? "🎵 Music Off" : "🎵 Music On"}
              onClick={() => {
                toggleMusicMute();
                audio.setMusicMuted(!save.musicMuted);
              }}
            />
          </div>
          <MenuButton
            label={`🎮 Touch HUD: ${save.touchControls.toUpperCase()}`}
            onClick={() => {
              audio.play("click");
              cycleTouchControls();
            }}
          />
          <MenuButton
            label="🏠 Home Lobby"
            onClick={() => {
              audio.play("click");
              goTitle();
            }}
          />
        </div>
      </div>
    </div>
  );
}

function MenuButton({ label, onClick, primary }: { label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={
        primary
          ? "rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 px-5 py-3 text-lg font-black text-amber-950 shadow-[0_4px_0_rgba(146,88,0,0.85)] transition active:translate-y-1 active:shadow-none"
          : "rounded-xl bg-white/10 px-4 py-3 text-sm font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:translate-y-1"
      }
    >
      {label}
    </button>
  );
}
