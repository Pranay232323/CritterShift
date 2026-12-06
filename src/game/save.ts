import type { SaveData } from "./types";
import { FIRST_LEVEL_ID, LEVELS } from "./levelData";
import { VEHICLES } from "./vehicles";
import { platformSdk } from "./platformSdk";

export const SAVE_KEY = "crittershift-save-v1";
const KEY = SAVE_KEY;

const DEFAULT_SAVE: SaveData = {
  bestTimeMs: null,
  bestEnergy: 0,
  totalEnergyBanked: 0,
  collectedEnergyIds: [],
  hiddenFound: [],
  unlockedColors: ["copper"],
  selectedColor: "copper",
  levelCompletedOnce: false,
  unlockedLevelIds: [FIRST_LEVEL_ID],
  selectedLevelId: FIRST_LEVEL_ID,
  unlockAllWorlds: false,
  bestTimes: {},
  worldStars: {},
  ghostRuns: {},
  unlockedVehicleIds: ["sprout"],
  selectedVehicleId: "sprout",
  vehicleUpgrades: { engine: 0, suspension: 0, jump: 0 },
  muted: false,
  musicMuted: false,
  touchControls: "auto",
};

export function loadSave(rawOverride?: string | null): SaveData {
  try {
    const raw =
      rawOverride !== undefined
        ? rawOverride
        : platformSdk.readCloudData(KEY) ?? (typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw);
    const unlockedVehicleIds = Array.isArray(parsed.unlockedVehicleIds)
      ? [...new Set(["sprout", ...parsed.unlockedVehicleIds])]
      : DEFAULT_SAVE.unlockedVehicleIds;
    const validLevelIds = new Set(LEVELS.map((l) => l.id));
    const savedUnlockedLevels = Array.isArray(parsed.unlockedLevelIds)
      ? parsed.unlockedLevelIds.filter((id: unknown): id is string => typeof id === "string" && validLevelIds.has(id))
      : [];
    // Migrate legacy saves where all 20 were auto-unlocked ONLY if they actually completed multiple worlds;
    // otherwise keep progressive unlocking starting from World 1 + completed worlds.
    const unlockedLevelIds = savedUnlockedLevels.length > 0 && savedUnlockedLevels.length < LEVELS.length
      ? [...new Set([FIRST_LEVEL_ID, ...savedUnlockedLevels])]
      : parsed.unlockAllWorlds
        ? LEVELS.map((l) => l.id)
        : [...new Set([FIRST_LEVEL_ID, ...Object.keys(parsed.bestTimes ?? {}).filter((id) => validLevelIds.has(id))])];

    const selectedLevelId = validLevelIds.has(parsed.selectedLevelId)
      && (Boolean(parsed.unlockAllWorlds) || unlockedLevelIds.includes(parsed.selectedLevelId))
      ? parsed.selectedLevelId
      : FIRST_LEVEL_ID;
    const selectedVehicleId = VEHICLES.some((vehicle) => vehicle.id === parsed.selectedVehicleId)
      && unlockedVehicleIds.includes(parsed.selectedVehicleId)
      ? parsed.selectedVehicleId
      : DEFAULT_SAVE.selectedVehicleId;

    const hiddenFound = Array.isArray(parsed.hiddenFound)
      ? [...new Set(parsed.hiddenFound.filter((id: unknown): id is string => typeof id === "string"))]
      : DEFAULT_SAVE.hiddenFound;
    const collectedEnergyIds = Array.isArray(parsed.collectedEnergyIds)
      ? [...new Set(parsed.collectedEnergyIds.filter((id: unknown): id is string => typeof id === "string"))]
      : DEFAULT_SAVE.collectedEnergyIds;

    const worldStars: Record<string, number> = {};
    if (parsed.worldStars && typeof parsed.worldStars === "object") {
      for (const [k, v] of Object.entries(parsed.worldStars)) {
        if (validLevelIds.has(k) && typeof v === "number" && Number.isFinite(v)) {
          worldStars[k] = Math.max(0, Math.min(3, Math.floor(v)));
        }
      }
    }

    const ghostRuns: SaveData["ghostRuns"] = {};
    if (parsed.ghostRuns && typeof parsed.ghostRuns === "object") {
      for (const [k, frames] of Object.entries(parsed.ghostRuns)) {
        if (validLevelIds.has(k) && Array.isArray(frames)) {
          ghostRuns[k] = frames.slice(0, 900);
        }
      }
    }

    return {
      ...DEFAULT_SAVE,
      ...parsed,
      hiddenFound,
      collectedEnergyIds,
      unlockedLevelIds,
      selectedLevelId,
      unlockAllWorlds: Boolean(parsed.unlockAllWorlds),
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === "object" ? parsed.bestTimes : {},
      worldStars,
      ghostRuns,
      unlockedVehicleIds,
      selectedVehicleId,
      musicMuted: Boolean(parsed.musicMuted),
      touchControls:
        parsed.touchControls === "on" || parsed.touchControls === "off"
          ? parsed.touchControls
          : "auto",
      vehicleUpgrades: {
        engine: boundedUpgrade(parsed.vehicleUpgrades?.engine),
        suspension: boundedUpgrade(parsed.vehicleUpgrades?.suspension),
        jump: boundedUpgrade(parsed.vehicleUpgrades?.jump),
      },
    };
  } catch (error) {
    console.error("Unable to read the CritterShift save; using a fresh save.", error);
    return { ...DEFAULT_SAVE };
  }

  function boundedUpgrade(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(5, Math.floor(value))) : 0;
  }
}

export function writeSave(data: SaveData) {
  const serialized = JSON.stringify(data);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(KEY, serialized);
    }
  } catch (error) {
    console.error("Unable to persist the CritterShift save.", error);
  }
  platformSdk.writeCloudData(KEY, serialized);
}
