import { audio } from "./engine/audio";
import { platformSdk } from "./platformSdk";
import { useGameStore } from "./store";

export async function runWithMidgameAd(afterAd: () => void): Promise<void> {
  const store = useGameStore.getState();
  if (store.adPlaying) return;

  await platformSdk.showMidgameAd(
    () => {
      useGameStore.getState().setAdPlaying(true);
      audio.setAdMuted(true);
    },
    () => {
      audio.setAdMuted(false);
      useGameStore.getState().setAdPlaying(false);
    }
  );
  afterAd();
}

export async function watchRewardedForEnergy(amount = 25): Promise<boolean> {
  const store = useGameStore.getState();
  if (store.adPlaying || !platformSdk.supportsAds()) return false;

  const rewarded = await platformSdk.showRewardedAd(
    () => {
      useGameStore.getState().setAdPlaying(true);
      audio.setAdMuted(true);
    },
    () => {
      audio.setAdMuted(false);
      useGameStore.getState().setAdPlaying(false);
    }
  );

  if (rewarded) {
    useGameStore.getState().bankBonusEnergy(amount);
    audio.play("hidden");
  }
  return rewarded;
}
