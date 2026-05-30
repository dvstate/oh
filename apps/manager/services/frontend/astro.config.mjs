import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";

// https://astro.build/config
export default defineConfig({
  integrations: [
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
  ],
  output: "static",
  build: {
    assets: "assets",
  },
  server: {
    host: "0.0.0.0",
    port: 6500,
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 6500,
  },
  // Vite configuration for development proxy
  // Proxies /api requests to Express backend during development
  vite: {
    server: {
      proxy: {
        "/api": {
          target: "http://localhost:6501",
          changeOrigin: true,
        },
      },
    },
  },
});
