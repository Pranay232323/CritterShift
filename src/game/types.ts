export type MovementForm = "roll" | "glide" | "magnet";

export type GameStatus =
  | "title"
  | "playing"
  | "paused"
  | "complete"
  | "customize"
  | "dead";

export interface ColorScheme {
  id: string;
  name: string;
  cost: number;
  primary: string;
  secondary: string;
  accent: string;
}

export interface GhostFrame {
  t: number;
  x: number;
  y: number;
  a: number;
  f: 1 | -1;
  m: 0 | 1 | 2;
}

export type TouchControlsMode = "auto" | "on" | "off";

export interface SaveData {
  bestTimeMs: number | null;
  bestEnergy: number;
  totalEnergyBanked: number;
  collectedEnergyIds: string[];
  hiddenFound: string[];
  unlockedColors: string[];
  selectedColor: string;
  levelCompletedOnce: boolean;
  unlockedLevelIds: string[];
  selectedLevelId: string;
  unlockAllWorlds: boolean;
  bestTimes: Record<string, number>;
  worldStars: Record<string, number>;
  ghostRuns: Record<string, GhostFrame[]>;
  unlockedVehicleIds: string[];
  selectedVehicleId: string;
  vehicleUpgrades: {
    engine: number;
    suspension: number;
    jump: number;
  };
  muted: boolean;
  musicMuted: boolean;
  touchControls: TouchControlsMode;
}

export interface HudSnapshot {
  form: MovementForm;
  energy: number;
  totalEnergyInLevel: number;
  hiddenFound: number;
  totalHidden: number;
  elapsedMs: number;
  speedKph: number;
  progress: number;
  grounded: boolean;
  nearMagnetSurface: boolean;
  magnetAttached: boolean;
  canGlide: boolean;
  wingEnergy: number;
  inUpdraft: boolean;
  recovering: boolean;
  message: string | null;
}
