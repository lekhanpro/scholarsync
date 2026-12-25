import { fileURLToPath } from "url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1];
const base =
  process.env.GITHUB_ACTIONS && repoName ? `/${repoName}/` : "/";

const clientDir = fileURLToPath(new URL(".", import.meta.url));
const repoDir = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode }) => {
  // The documented place for VITE_* settings is the repository's root .env;
  // Vite itself only reads client/.env, which still wins when both exist.
  Object.assign(process.env, {
    ...loadEnv(mode, repoDir, "VITE_"),
    ...loadEnv(mode, clientDir, "VITE_"),
  });

  return {
    plugins: [react()],
    base,
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: "http://localhost:3001",
          changeOrigin: true,
        },
      },
    },
  };
});
