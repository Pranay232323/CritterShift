import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { platformSdk } from "./game/platformSdk";
import { audio } from "./game/engine/audio";
import { useGameStore } from "./game/store";

void platformSdk
  .init((muted) => {
    audio.setPortalMuted(muted);
  })
  .then(() => {
    useGameStore.getState().hydrateFromCloud();
  });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
