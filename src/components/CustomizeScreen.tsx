import { useEffect, useRef, useState } from "react";
import { COLOR_SCHEMES, getColorScheme } from "../game/colorSchemes";
import { useGameStore } from "../game/store";
import { audio } from "../game/engine/audio";
import { getVehicle, VEHICLES } from "../game/vehicles";
import { drawShiftling } from "../game/engine/drawShiftling";
import { platformSdk } from "../game/platformSdk";
import { watchRewardedForEnergy } from "../game/portalActions";
import { useIsMobileDevice } from "../utils/useTouchMode";
import type { MovementForm } from "../game/types";

type GarageTab = "vehicles" | "paint" | "upgrades";

export default function CustomizeScreen() {
  const save = useGameStore((s) => s.save);
  const selectColor = useGameStore((s) => s.selectColor);
  const closeCustomize = useGameStore((s) => s.closeCustomize);
  const status = useGameStore((s) => s.status);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const selectVehicle = useGameStore((s) => s.selectVehicle);
  const purchaseUpgrade = useGameStore((s) => s.purchaseUpgrade);
  const isMobile = useIsMobileDevice();

  const [previewForm, setPreviewForm] = useState<MovementForm>("roll");
  const [mobileTab, setMobileTab] = useState<GarageTab>("vehicles");
  const [rewardBusy, setRewardBusy] = useState(false);
  const showRewardButton = platformSdk.supportsAds();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();
    const render = (now: number) => {
      const t = (now - start) / 1000;
      const dpr = isMobile ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const w = 360;
      const h = 150;
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#1e293b");
      sky.addColorStop(1, "#0f172a");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(0, 114, w, 4);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 118, w, 32);

      const vehicle = getVehicle(selectedVehicleId);
      const colors = getColorScheme(save.selectedColor);
      const wheelOffsetX = Math.round(vehicle.bodyWidth * 0.38);
      const wheelOffsetY = Math.round(vehicle.bodyHeight * 0.52);
      const cx = w / 2;
      const bob = previewForm === "glide" ? Math.sin(t * 3) * 8 - 18 : previewForm === "magnet" ? -14 : 0;
      const cy = 114 - vehicle.wheelRadius - wheelOffsetY + bob;
      const spin = previewForm === "roll" ? t * 4 : t * 1.5;

      drawShiftling(
        ctx,
        cx,
        cy,
        colors,
        {
          form: previewForm,
          vehicleId: vehicle.id,
          wheelRadius: vehicle.wheelRadius,
          angle: previewForm === "glide" ? Math.sin(t * 2) * 0.08 : 0,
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
  }, [selectedVehicleId, save.selectedColor, previewForm, isMobile]);

  const activeVehicle = getVehicle(selectedVehicleId);

  // Mobile landscape 2-pane Garage (fits 100dvh with zero whole-page scroll!)
  if (isMobile) {
    return (
      <div
        className="touch-game-surface flex h-[100dvh] w-full flex-col overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-3 py-2 text-white"
        style={{
          paddingTop: "max(0.45rem, env(safe-area-inset-top))",
          paddingBottom: "max(0.45rem, env(safe-area-inset-bottom))",
          paddingLeft: "max(0.75rem, env(safe-area-inset-left))",
          paddingRight: "max(0.75rem, env(safe-area-inset-right))",
        }}
      >
        <div className="mx-auto flex w-full max-w-5xl shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-black italic tracking-tight">SHIFTLING GARAGE</h1>
            <span className="rounded bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-300 ring-1 ring-amber-300/35">
              ⚡ {save.totalEnergyBanked}
            </span>
            {showRewardButton && (
              <button
                disabled={rewardBusy}
                onClick={async () => {
                  setRewardBusy(true);
                  await watchRewardedForEnergy(25);
                  setRewardBusy(false);
                }}
                className="rounded bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black text-emerald-200 ring-1 ring-emerald-400/45 disabled:opacity-50"
              >
                📺 +25⚡
              </button>
            )}
          </div>
          <button
            onClick={() => {
              audio.play("click");
              closeCustomize();
            }}
            className="rounded-xl bg-white/15 px-3.5 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/25 active:scale-95"
          >
            {status === "customize" ? "← Back" : "Done"}
          </button>
        </div>

        <div className="mx-auto mt-2 grid min-h-0 w-full max-w-5xl flex-1 grid-cols-12 gap-2.5">
          {/* Left Pane: Live Preview & Stats */}
          <div className="col-span-5 flex min-h-0 flex-col justify-between rounded-2xl bg-white/5 p-2.5 ring-1 ring-white/15">
            <div className="flex items-center justify-between gap-1">
              <div className="min-w-0">
                <div className="truncate text-sm font-black text-white">{activeVehicle.name}</div>
                <div className="truncate text-[10px] text-slate-300">{activeVehicle.description}</div>
              </div>
            </div>

            <div className="my-1.5 flex min-h-0 flex-1 items-center justify-center">
              <canvas
                ref={canvasRef}
                className="h-full max-h-[130px] w-full max-w-[320px] rounded-xl object-contain ring-1 ring-sky-400/35"
              />
            </div>

            <div className="mb-1.5 flex justify-center gap-1">
              {(["roll", "glide", "magnet"] as MovementForm[]).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    audio.play("click");
                    setPreviewForm(f);
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    previewForm === f ? "bg-amber-400 text-amber-950" : "bg-white/10 text-slate-300"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="space-y-1 text-[10px]">
              <StatBar label="Speed" pct={((activeVehicle.maxSpeed + save.vehicleUpgrades.engine * 0.8 - 11) / 11) * 100} compact />
              <StatBar label="Climb" pct={((activeVehicle.drive + save.vehicleUpgrades.engine * 0.035 - 0.14) / 0.33) * 100} compact />
              <StatBar label="Jump" pct={((activeVehicle.jump + save.vehicleUpgrades.jump * 0.55 - 7) / 6) * 100} compact />
              <StatBar label="Grip" pct={(activeVehicle.suspension + save.vehicleUpgrades.suspension * 0.02) * 100} compact />
            </div>
          </div>

          {/* Right Pane: Tabbed Rides / Paint / Upgrades */}
          <div className="col-span-7 flex min-h-0 flex-col rounded-2xl bg-white/5 p-2.5 ring-1 ring-white/15">
            <div className="mb-2 grid shrink-0 grid-cols-3 gap-1.5">
              {(
                [
                  { id: "vehicles", label: "🚗 Rides" },
                  { id: "paint", label: "🎨 Paint" },
                  { id: "upgrades", label: "⚙ Upgrades" },
                ] as { id: GarageTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    audio.play("click");
                    setMobileTab(tab.id);
                  }}
                  className={`rounded-xl py-1.5 text-xs font-extrabold transition ${
                    mobileTab === tab.id
                      ? "bg-amber-400 text-amber-950"
                      : "bg-slate-800/80 text-slate-300 ring-1 ring-white/10"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {mobileTab === "vehicles" && (
                <div className="grid grid-cols-2 gap-2">
                  {VEHICLES.map((vehicle) => {
                    const unlocked = save.unlockedVehicleIds.includes(vehicle.id);
                    const selected = selectedVehicleId === vehicle.id;
                    const affordable = save.totalEnergyBanked >= vehicle.cost;
                    return (
                      <button
                        key={vehicle.id}
                        onClick={() => {
                          audio.resume();
                          audio.play("click");
                          selectVehicle(vehicle.id);
                        }}
                        disabled={!unlocked && !affordable}
                        className={`rounded-xl p-2.5 text-left ring-2 transition disabled:opacity-45 ${
                          selected
                            ? "bg-amber-400/15 ring-amber-300"
                            : "bg-white/5 ring-white/10"
                        }`}
                      >
                        <span className="block text-xs font-black text-white">{vehicle.name}</span>
                        <span className="mt-0.5 block line-clamp-2 text-[10px] text-slate-300">{vehicle.description}</span>
                        <span className="mt-1.5 block text-[10px] font-extrabold text-amber-300">
                          {selected ? "✓ EQUIPPED" : unlocked ? "TAP TO EQUIP" : affordable ? `UNLOCK · ${vehicle.cost} ⚡` : `NEED ${vehicle.cost} ⚡`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mobileTab === "paint" && (
                <div className="grid grid-cols-3 gap-2">
                  {COLOR_SCHEMES.map((scheme) => {
                    const unlocked = save.unlockedColors.includes(scheme.id);
                    const selected = save.selectedColor === scheme.id;
                    const affordable = save.totalEnergyBanked >= scheme.cost;
                    return (
                      <button
                        key={scheme.id}
                        onClick={() => {
                          audio.play("click");
                          selectColor(scheme.id);
                        }}
                        className={`flex flex-col items-center gap-1 rounded-xl p-2 ring-2 transition ${
                          selected
                            ? "bg-amber-400/15 ring-amber-300"
                            : "bg-white/5 ring-white/10"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="h-4 w-4 rounded-full border border-white/25" style={{ backgroundColor: scheme.primary }} />
                          <span className="h-4 w-4 rounded-full border border-white/25" style={{ backgroundColor: scheme.secondary }} />
                          <span className="h-4 w-4 rounded-full border border-white/25" style={{ backgroundColor: scheme.accent }} />
                        </div>
                        <span className="text-[11px] font-bold text-white">{scheme.name}</span>
                        {!unlocked && (
                          <span className={`text-[10px] font-extrabold ${affordable ? "text-emerald-300" : "text-rose-400"}`}>
                            🔒 {scheme.cost}⚡
                          </span>
                        )}
                        {unlocked && selected && <span className="text-[9px] font-extrabold text-amber-300">✓ EQUIPPED</span>}
                        {unlocked && !selected && <span className="text-[9px] text-slate-400">Equip</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              {mobileTab === "upgrades" && (
                <div className="grid grid-cols-3 gap-2">
                  <UpgradeCard
                    label="Engine"
                    detail="Faster top speed & hill climb."
                    level={save.vehicleUpgrades.engine}
                    energy={save.totalEnergyBanked}
                    onBuy={() => purchaseUpgrade("engine")}
                    compact
                  />
                  <UpgradeCard
                    label="Suspension"
                    detail="Softer landings & wheel grip."
                    level={save.vehicleUpgrades.suspension}
                    energy={save.totalEnergyBanked}
                    onBuy={() => purchaseUpgrade("suspension")}
                    compact
                  />
                  <UpgradeCard
                    label="Jump Springs"
                    detail="Higher jump & glide lift."
                    level={save.vehicleUpgrades.jump}
                    energy={save.totalEnergyBanked}
                    onBuy={() => purchaseUpgrade("jump")}
                    compact
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Original Desktop Workshop UI (unchanged!)
  return (
    <div className="flex min-h-screen w-full flex-col items-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-white sm:py-8">
      <div className="mb-5 flex w-full max-w-4xl items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-300">Wildwheel Workshop</span>
          <h1 className="text-2xl font-black italic tracking-tight sm:text-3xl">SHIFTLING GARAGE</h1>
        </div>
        <div className="flex items-center gap-2">
          {showRewardButton && (
            <button
              disabled={rewardBusy}
              onClick={async () => {
                setRewardBusy(true);
                await watchRewardedForEnergy(25);
                setRewardBusy(false);
              }}
              className="rounded-2xl bg-emerald-400/20 px-3.5 py-2 text-xs font-black text-emerald-200 ring-1 ring-emerald-400/45 transition hover:bg-emerald-400/30 disabled:opacity-50"
            >
              📺 Watch Ad (+25⚡)
            </button>
          )}
          <div className="rounded-2xl bg-amber-400/15 px-4 py-2 text-sm font-black text-amber-300 ring-1 ring-amber-300/40">
            ⚡ {save.totalEnergyBanked} Energy
          </div>
          <button
            onClick={() => {
              audio.play("click");
              closeCustomize();
            }}
            className="rounded-2xl bg-white/15 px-4 py-2 text-sm font-extrabold text-white ring-1 ring-white/25 transition hover:bg-white/25"
          >
            {status === "customize" ? "← Back" : "Done"}
          </button>
        </div>
      </div>

      {/* Live Preview Stage */}
      <div className="mb-7 flex w-full max-w-4xl flex-col items-center gap-4 rounded-3xl bg-white/5 p-4 shadow-2xl ring-1 ring-white/15 backdrop-blur-md sm:flex-row sm:items-stretch">
        <div className="flex flex-col items-center gap-2">
          <canvas
            ref={canvasRef}
            className="h-[150px] w-[320px] rounded-2xl ring-2 ring-sky-400/35 sm:w-[360px]"
          />
          <div className="flex gap-1.5">
            {(["roll", "glide", "magnet"] as MovementForm[]).map((f) => (
              <button
                key={f}
                onClick={() => {
                  audio.play("click");
                  setPreviewForm(f);
                }}
                className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider transition ${
                  previewForm === f
                    ? "bg-amber-400 text-amber-950"
                    : "bg-white/10 text-slate-300 hover:bg-white/20"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-2 px-2">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-white">{activeVehicle.name}</h2>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300 ring-1 ring-emerald-400/40">
                EQUIPPED
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-300">{activeVehicle.description}</p>
          </div>
          <div className="space-y-1.5 text-xs">
            <StatBar label="Top Speed" pct={((activeVehicle.maxSpeed + save.vehicleUpgrades.engine * 0.8 - 11) / 11) * 100} />
            <StatBar label="Climb Drive" pct={((activeVehicle.drive + save.vehicleUpgrades.engine * 0.035 - 0.14) / 0.33) * 100} />
            <StatBar label="Jump Lift" pct={((activeVehicle.jump + save.vehicleUpgrades.jump * 0.55 - 7) / 6) * 100} />
            <StatBar label="Grip & Susp." pct={(activeVehicle.suspension + save.vehicleUpgrades.suspension * 0.02) * 100} />
          </div>
        </div>
      </div>

      <section className="w-full max-w-4xl">
        <h2 className="mb-3 text-lg font-black uppercase tracking-wider text-slate-200">Paint Schemes</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
          {COLOR_SCHEMES.map((scheme) => {
            const unlocked = save.unlockedColors.includes(scheme.id);
            const selected = save.selectedColor === scheme.id;
            const affordable = save.totalEnergyBanked >= scheme.cost;
            return (
              <button
                key={scheme.id}
                onClick={() => {
                  audio.play("click");
                  selectColor(scheme.id);
                }}
                className={`flex flex-col items-center gap-1.5 rounded-2xl p-3 ring-2 transition active:scale-95 ${
                  selected
                    ? "bg-amber-400/15 ring-amber-300 shadow-lg"
                    : "bg-white/5 ring-white/10 hover:bg-white/10"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-5 w-5 rounded-full border border-white/25" style={{ backgroundColor: scheme.primary }} />
                  <span className="h-5 w-5 rounded-full border border-white/25" style={{ backgroundColor: scheme.secondary }} />
                  <span className="h-5 w-5 rounded-full border border-white/25" style={{ backgroundColor: scheme.accent }} />
                </div>
                <span className="text-xs font-bold text-white">{scheme.name}</span>
                {!unlocked && (
                  <span className={`text-[11px] font-extrabold ${affordable ? "text-emerald-300" : "text-rose-400"}`}>
                    🔒 {scheme.cost}⚡
                  </span>
                )}
                {unlocked && selected && <span className="text-[10px] font-extrabold text-amber-300">✓ EQUIPPED</span>}
                {unlocked && !selected && <span className="text-[10px] font-semibold text-slate-400">Equip</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-8 w-full max-w-4xl">
        <h2 className="mb-3 text-lg font-black uppercase tracking-wider text-slate-200">Choose Your Machine</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {VEHICLES.map((vehicle) => {
            const unlocked = save.unlockedVehicleIds.includes(vehicle.id);
            const selected = selectedVehicleId === vehicle.id;
            const affordable = save.totalEnergyBanked >= vehicle.cost;
            return (
              <button
                key={vehicle.id}
                onClick={() => {
                  audio.resume();
                  audio.play("click");
                  selectVehicle(vehicle.id);
                }}
                disabled={!unlocked && !affordable}
                className={`rounded-2xl p-4 text-left ring-2 transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected
                    ? "bg-amber-400/15 ring-amber-300 shadow-lg"
                    : "bg-white/5 ring-white/10 hover:bg-white/10"
                }`}
              >
                <span className="block text-base font-black text-white">{vehicle.name}</span>
                <span className="mt-1 block min-h-9 text-xs font-medium text-slate-300">{vehicle.description}</span>
                <span className="mt-2 block text-xs font-extrabold text-amber-300">
                  {selected ? "✓ EQUIPPED" : unlocked ? "TAP TO EQUIP" : affordable ? `UNLOCK · ${vehicle.cost} ⚡` : `NEED ${vehicle.cost} ⚡`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-8 w-full max-w-4xl">
        <h2 className="mb-3 text-lg font-black uppercase tracking-wider text-slate-200">Workshop Upgrades</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <UpgradeCard
            label="Engine"
            detail="More pull uphill and a higher top speed."
            level={save.vehicleUpgrades.engine}
            energy={save.totalEnergyBanked}
            onBuy={() => purchaseUpgrade("engine")}
          />
          <UpgradeCard
            label="Suspension"
            detail="Softer landings and better wheel contact."
            level={save.vehicleUpgrades.suspension}
            energy={save.totalEnergyBanked}
            onBuy={() => purchaseUpgrade("suspension")}
          />
          <UpgradeCard
            label="Jump Springs"
            detail="More height and lift while gliding."
            level={save.vehicleUpgrades.jump}
            energy={save.totalEnergyBanked}
            onBuy={() => purchaseUpgrade("jump")}
          />
        </div>
      </section>
    </div>
  );
}

function StatBar({ label, pct, compact = false }: { label: string; pct: number; compact?: boolean }) {
  const clamped = Math.max(12, Math.min(100, Math.round(pct)));
  return (
    <div className="flex items-center gap-2">
      <span className={`${compact ? "w-12" : "w-24"} font-bold text-slate-300`}>{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10 sm:h-2">
        <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400 transition-all" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function UpgradeCard({
  label,
  detail,
  level,
  energy,
  onBuy,
  compact = false,
}: {
  label: string;
  detail: string;
  level: number;
  energy: number;
  onBuy: () => void;
  compact?: boolean;
}) {
  const cost = 15 + level * 12;
  const maxed = level >= 5;
  return (
    <div className={`rounded-2xl bg-white/5 ${compact ? "flex flex-col justify-between p-2.5" : "p-4"} ring-1 ring-white/15`}>
      <div>
        <div className="flex items-center justify-between gap-1">
          <h3 className={`${compact ? "text-xs" : ""} font-extrabold text-white`}>{label}</h3>
          <span className={`rounded-full bg-white/10 ${compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs"} font-black text-amber-300`}>
            {level}/5
          </span>
        </div>
        <p className={`${compact ? "mt-1 text-[10px]" : "mt-2 min-h-10 text-xs"} font-medium text-slate-300`}>{detail}</p>
      </div>
      <button
        disabled={maxed || energy < cost}
        onClick={() => {
          audio.play("click");
          onBuy();
        }}
        className={`${compact ? "mt-2 py-1.5 text-xs" : "mt-3 py-2 text-sm"} w-full rounded-xl bg-amber-300 px-2 font-extrabold text-amber-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-40`}
      >
        {maxed ? "MAX" : `Up · ${cost}⚡`}
      </button>
    </div>
  );
}
