import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import path from "path"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "O Studio",
        short_name: "O Studio",
        description:
          "Automatic, intention-driven short video editor that runs in your browser.",
        id: "/",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#FDF8F3",
        theme_color: "#FFC48A",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
        navigateFallback: "/index.html",
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // The analysis worker dynamic-imports mediabunny, so it code-splits —
  // worker chunks must be ES modules (IIFE cannot split) (M4, Stage 11).
  worker: {
    format: "es",
  },
})
