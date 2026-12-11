import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    base: env.VITE_BASE_PATH || "/",
    plugins: [
      react(),
      {
        name: "private-course-content",
        enforce: "pre",
        load(id) {
          if (
            env.VITE_ONLINE === "true" &&
            id.replaceAll("\\", "/").endsWith("/src/local-content.ts")
          )
            return "export const localContent = {};";
        },
      },
    ],
    build: { chunkSizeWarningLimit: 1600 },
  };
});
