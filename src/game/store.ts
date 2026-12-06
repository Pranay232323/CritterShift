import { create } from "zustand";
import type { GameStatus, GhostFrame, HudSnapshot, SaveData, TouchControlsMode } from "./types";
import { loadSave, SAVE_KEY, writeSave } from "./save";
import { getColorScheme } from "./colorSchemes";
import { FIRST_LEVEL_ID, getLevelById, getNextLevel } from "./levelData";
import { getVehicle, VEHICLES } from "./vehicles";
import { platformSdk } from "./platformSdk";

export interface LevelCompleteStats {
  levelId: string;
  timeMs: number;
  energy: number;
  totalEnergy: number;
  hidden: number;
  totalHidden: number;
  hiddenIds: string[];
  isNewBest: boolean;
  stars: number;
  newStars: number;
  parTimeMs: number;
  beatPar: boolean;
  collectedBonus: boolean;
}

interface StoreState {
  status: GameStatus;
  hud: HudSnapshot;
  save: SaveData;
  lastRunStats: LevelCompleteStats | null;
  selectedLevelId: string;
  selectedVehicleId: string;
  runToken: number; // bumped on each (re)start so the canvas remounts the engine cleanly
  adPlaying: boolean;
  setAdPlaying: (playing: boolean) => void;
  setStatus: (s: GameStatus) => void;
  selectLevel: (levelId: string) => void;
  toggleUnlockAllWorlds: () => void;
  selectVehicle: (vehicleId: string) => void;
  purchaseUpgrade: (upgrade: "engine" | "suspension" | "jump") => void;
  bankEnergy: (orbId: string) => void;
  bankBonusEnergy: (amount: number) => void;
  startGame: (levelId?: string) => void;
  restart: () => void;
  updateHud: (hud: HudSnapshot) => void;
  completeLevel: (stats: Omit<LevelCompleteStats, "isNewBest" | "stars" | "newStars" | "parTimeMs" | "beatPar" | "collectedBonus"> & { ghostFrames?: GhostFrame[] }) => void;
  goTitle: () => void;
  openCustomize: () => void;
  closeCustomize: () => void;
  selectColor: (id: string) => void;
  toggleMute: () => void;
  toggleMusicMute: () => void;
  cycleTouchControls: () => void;
  hydrateFromCloud: () => void;
}

const initialHud: HudSnapshot = {
  form: "roll",
  energy: 0,
  totalEnergyInLevel: 0,
  hiddenFound: 0,
  totalHidden: 0,
  elapsedMs: 0,
  speedKph: 0,
  progress: 0,
  grounded: true,
  nearMagnetSurface: false,
  magnetAttached: false,
  canGlide: false,
  wingEnergy: 1,
  inUpdraft: false,
  recovering: false,
  message: null,
};

const initialSave = loadSave();

export const useGameStore = create<StoreState>((set, get) => ({
  status: "title",
  hud: initialHud,
  save: initialSave,
  lastRunStats: null,
  selectedLevelId: initialSave.selectedLevelId || FIRST_LEVEL_ID,
  selectedVehicleId: initialSave.selectedVehicleId,
  runToken: 0,
  adPlaying: false,
  setAdPlaying: (adPlaying) => set({ adPlaying }),
  setStatus: (s) => set({ status: s }),
  selectLevel: (levelId) => {
    const curSave = get().save;
    if (!curSave.unlockAllWorlds && !curSave.unlockedLevelIds.includes(levelId)) return;
    const save = { ...curSave, selectedLevelId: levelId };
    writeSave(save);
    set({ selectedLevelId: levelId, save });
  },
  toggleUnlockAllWorlds: () => {
    const cur = get().save;
    const save = { ...cur, unlockAllWorlds: !cur.unlockAllWorlds };
    writeSave(save);
    set({ save });
  },
  selectVehicle: (vehicleId) => {
    const save = { ...get().save };
    const vehicle = getVehicle(vehicleId);
    if (!VEHICLES.some((candidate) => candidate.id === vehicleId)) return;
    if (!save.unlockedVehicleIds.includes(vehicleId)) {
      if (save.totalEnergyBanked < vehicle.cost) return;
      save.totalEnergyBanked -= vehicle.cost;
      save.unlockedVehicleIds = [...save.unlockedVehicleIds, vehicleId];
    }
    save.selectedVehicleId = vehicleId;
    writeSave(save);
    set({ selectedVehicleId: vehicleId, save });
  },
  purchaseUpgrade: (upgrade) => {
    const save = { ...get().save, vehicleUpgrades: { ...get().save.vehicleUpgrades } };
    const currentLevel = save.vehicleUpgrades[upgrade];
    if (currentLevel >= 5) return;
    const cost = 15 + currentLevel * 12;
    if (save.totalEnergyBanked < cost) return;
    save.totalEnergyBanked -= cost;
    save.vehicleUpgrades[upgrade] = currentLevel + 1;
    writeSave(save);
    set({ save });
  },
  bankEnergy: (orbId) => {
    const current = get().save;
    if (current.collectedEnergyIds.includes(orbId)) return;
    const save = {
      ...current,
      totalEnergyBanked: current.totalEnergyBanked + 1,
      collectedEnergyIds: [...current.collectedEnergyIds, orbId],
    };
    writeSave(save);
    set({ save });
  },
  bankBonusEnergy: (amount) => {
    if (amount <= 0) return;
    const current = get().save;
    const save = {
      ...current,
      totalEnergyBanked: current.totalEnergyBanked + amount,
    };
    writeSave(save);
    set({ save });
  },
  startGame: (levelId) => {
    const selectedLevelId = levelId ?? get().selectedLevelId;
    const save = { ...get().save, selectedLevelId };
    writeSave(save);
    set((st) => ({
      status: "playing",
      selectedLevelId,
      save,
      runToken: st.runToken + 1,
      lastRunStats: null,
    }));
  },
  restart: () => set((st) => ({ status: "playing", runToken: st.runToken + 1, lastRunStats: null })),
  updateHud: (hud) => set({ hud }),
  completeLevel: (stats) => {
    const save = { ...get().save };
    const levelDef = getLevelById(stats.levelId);
    const parTimeMs = levelDef.parTimeMs ?? 45000;
    const previousLevelBest = save.bestTimes[stats.levelId]
      ?? (stats.levelId === FIRST_LEVEL_ID ? save.bestTimeMs : null);
    const isNewBest = previousLevelBest === null || previousLevelBest === undefined || stats.timeMs < previousLevelBest;
    if (save.bestTimeMs === null || stats.timeMs < save.bestTimeMs) save.bestTimeMs = stats.timeMs;
    save.bestEnergy = Math.max(save.bestEnergy, stats.energy);
    save.levelCompletedOnce = true;

    const beatPar = stats.timeMs <= parTimeMs;
    const collectedBonus = stats.energy >= Math.ceil(stats.totalEnergy * 0.75)
      || (stats.totalHidden > 0 && stats.hidden >= stats.totalHidden);
    const stars = 1 + (beatPar ? 1 : 0) + (collectedBonus ? 1 : 0);
    const prevStars = save.worldStars[stats.levelId] ?? 0;
    const newStars = Math.max(0, stars - prevStars);
    save.worldStars = {
      ...save.worldStars,
      [stats.levelId]: Math.max(prevStars, stars),
    };

    const newlyFoundHidden = stats.hiddenIds.filter((id) => !save.hiddenFound.includes(id));
    if (newlyFoundHidden.length > 0) {
      save.hiddenFound = [...save.hiddenFound, ...newlyFoundHidden];
    }
    const completionBonus = 10 + newlyFoundHidden.length * 5 + newStars * 5;
    save.totalEnergyBanked += completionBonus;

    save.bestTimes = {
      ...save.bestTimes,
      [stats.levelId]: Math.min(previousLevelBest ?? Infinity, stats.timeMs),
    };
    if (isNewBest && stats.ghostFrames && stats.ghostFrames.length > 0) {
      save.ghostRuns = {
        ...save.ghostRuns,
        [stats.levelId]: stats.ghostFrames.slice(0, 900),
      };
    }
    const nextLevel = getNextLevel(stats.levelId);
    if (nextLevel && !save.unlockedLevelIds.includes(nextLevel.id)) {
      save.unlockedLevelIds = [...save.unlockedLevelIds, nextLevel.id];
    }
    if (stars >= 3) {
      platformSdk.happytime();
    }
    writeSave(save);
    set({
      status: "complete",
      save,
      lastRunStats: {
        ...stats,
        isNewBest,
        stars,
        newStars,
        parTimeMs,
        beatPar,
        collectedBonus,
      },
    });
  },
  goTitle: () => set({ status: "title" }),
  openCustomize: () => set({ status: "customize" }),
  closeCustomize: () => set({ status: "title" }),
  selectColor: (id) => {
    const save = { ...get().save };
    if (!save.unlockedColors.includes(id)) {
      const scheme = getColorScheme(id);
      if (save.totalEnergyBanked >= scheme.cost) {
        save.unlockedColors = [...save.unlockedColors, id];
        save.totalEnergyBanked -= scheme.cost;
      } else {
        return;
      }
    }
    save.selectedColor = id;
    writeSave(save);
    set({ save });
  },
  toggleMute: () => {
    const save = { ...get().save };
    save.muted = !save.muted;
    writeSave(save);
    set({ save });
  },
  toggleMusicMute: () => {
    const save = { ...get().save };
    save.musicMuted = !save.musicMuted;
    writeSave(save);
    set({ save });
  },
  cycleTouchControls: () => {
    const cur = get().save.touchControls;
    const next: TouchControlsMode = cur === "auto" ? "on" : cur === "on" ? "off" : "auto";
    const save: SaveData = { ...get().save, touchControls: next };
    writeSave(save);
    set({ save });
  },
  hydrateFromCloud: () => {
    const cloudRaw = platformSdk.readCloudData(SAVE_KEY);
    if (cloudRaw) {
      const save = loadSave(cloudRaw);
      set({
        save,
        selectedLevelId: save.selectedLevelId || FIRST_LEVEL_ID,
        selectedVehicleId: save.selectedVehicleId,
      });
    } else {
      const cur = get().save;
      if (cur.unlockedLevelIds.length > 1 || cur.totalEnergyBanked > 0 || cur.levelCompletedOnce) {
        platformSdk.writeCloudData(SAVE_KEY, JSON.stringify(cur));
      }
    }
  },
}));
