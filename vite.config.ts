import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import vercel from "./vercel.json" with { type: "json" };

export default defineConfig({
  preview: {
    headers: Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value])),
  },
  plugins: [
    // src/main.tsx registers /sw.js itself; public/manifest.webmanifest stays hand-written.
    VitePWA({
      injectRegister: false,
      manifest: false,
      workbox: {
        cacheId: "pocket-park",
        globPatterns: ["**/*"],
        globIgnores: ["**/cover.jpg", "**/node_modules/**", "**/fraunces-*.woff"],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
});
