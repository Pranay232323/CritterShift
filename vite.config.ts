import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const portalScript =
    mode === "crazygames"
      ? '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
      : mode === "poki"
        ? '<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>'
        : "";

  return {
    base: "./",
    plugins: [
      react(),
      tailwindcss(),
      viteSingleFile(),
      {
        name: "inject-portal-sdk",
        transformIndexHtml(html) {
          if (!portalScript) return html;
          return html.replace("</head>", `  ${portalScript}\n  </head>`);
        },
      },
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
  };
});
