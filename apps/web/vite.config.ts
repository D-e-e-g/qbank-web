import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the screens run on Vite's server and send API requests to the API on port 8080,
// which runs on its own (it lives in D-E-A-G/qbank-server). `vite preview` sends them there too.
const api = "http://localhost:8080";

export default defineConfig({
  plugins: [react()],
  build: {
    // One bundle on purpose: with no chunks loaded later, a tab left open across a deploy never asks
    // for a chunk the new image no longer has (a missing asset is a 404). At about 150 KB gzipped it
    // loads quickly; the limit still flags a jump well past today's size (524 KB).
    chunkSizeWarningLimit: 640,
  },
  server: {
    proxy: {
      "/api": api,
      "/health": api,
      "/openapi.json": api,
    },
  },
});
