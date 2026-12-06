import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { runWithMidgameAd } from "../game/portalActions";
import { useIsMobileDevice } from "../utils/useTouchMode";

export default function PauseMenu({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  const goTitle = useGameStore((s) => s.goTitle);
  const save = useGameStore((s) => s.save);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleMusicMute = useGameStore((s) => s.toggleMusicMute);
  const cycleTouchControls = useGameStore((s) => s.cycleTouchControls);
  const isMobile = useIsMobileDevice();

  if (isMobile) {
    return (
      <div className="touch-game-surface absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-3">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 p-4 text-center text-white shadow-2xl ring-2 ring-white/20">
          <div className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-300">Race Paused</div>
          <h2 className="mb-3 text-xl font-black tracking-wide">PAUSED</h2>
          <div className="grid grid-cols-2 gap-2">
            <MenuButton
              label="▶ Resume Race"
              onClick={() => {
                audio.play("click");
                onResume();
              }}
              primary
              compact
            />
            <MenuButton
              label="↻ Restart Stage"
              onClick={() => {
                audio.play("click");
                void runWithMidgameAd(() => onRestart());
              }}
              compact
            />
            <MenuButton
              label={save.muted ? "🔇 SFX Off" : "🔊 SFX On"}
              onClick={() => {
                toggleMute();
                audio.setMuted(!save.muted);
              }}
              compact
            />
            <MenuButton
              label={save.musicMuted ? "🎵 Music Off" : "🎵 Music On"}
              onClick={() => {
                toggleMusicMute();
                audio.setMusicMuted(!save.musicMuted);
              }}
              compact
            />
            <MenuButton
              label={`🎮 Touch: ${save.touchControls.toUpperCase()}`}
              onClick={() => {
                audio.play("click");
                cycleTouchControls();
              }}
              compact
            />
            <MenuButton
              label="🏠 Home Lobby"
              onClick={() => {
                audio.play("click");
                goTitle();
              }}
              compact
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="w-80 rounded-3xl bg-slate-900 p-6 text-center text-white shadow-2xl ring-2 ring-white/20">
        <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-300">Race Paused</div>
        <h2 className="mb-5 mt-1 text-2xl font-black tracking-wide">PAUSED</h2>
        <div className="flex flex-col gap-3">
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
              void runWithMidgameAd(() => onRestart());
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

function MenuButton({
  label,
  onClick,
  primary,
  compact = false,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  compact?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={
        primary
          ? `rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 ${compact ? "px-3 py-2.5 text-sm" : "px-5 py-3 text-lg"} font-black text-amber-950 shadow-[0_4px_0_rgba(146,88,0,0.85)] transition active:translate-y-1 active:shadow-none`
          : `rounded-xl bg-white/10 ${compact ? "px-3 py-2.5 text-xs" : "px-4 py-3 text-sm"} font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:translate-y-1`
      }
    >
      {label}
    </button>
  );
}
