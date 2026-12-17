import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    base: env.VITE_BASE_PATH || "/",
    server: {
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.academic/**",
          "**/ROAD TO 30-30 - VERIFIED SOURCE MATERIALS/**",
        ],
      },
      watch: {
        ignored: [
          "**/.academic/**",
          "**/ROAD TO 30-30 - VERIFIED SOURCE MATERIALS/**",
        ],
      },
    },
    plugins: [
      react(),
      {
        name: "loopback-academic-library",
        apply: "serve",
        async configureServer(server) {
          if (
            mode === "test" ||
            env.VITE_ONLINE === "true" ||
            server.config.server.host !== "127.0.0.1" ||
            server.config.plugins.some(
              (p) => p.name === "isolated-local-review",
            )
          )
            return;
          const modulePath = new URL(
            "./scripts/academic/local.mjs",
            import.meta.url,
          ).href;
          const { mountAcademicDev } = await import(modulePath);
          mountAcademicDev(server);
        },
      },
      {
        name: "private-course-content",
        enforce: "pre",
        load(id) {
          if (env.VITE_ONLINE === "true" && id.replaceAll("\\", "/").endsWith("/src/local-rules.ts"))
            return 'export * from "./online/empty-rules";';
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
