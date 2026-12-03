import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";

// VITE_BASE: the folder the site is served from, e.g. "/isd-csci426-phase1/" on GitHub Pages.
// VITE_API_URL: the API's address when it is not on the same server (e.g. the Render backend).
export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [
    react(),
    {
      // GitHub Pages serves 404.html for unknown paths, so a copy of the app lets
      // deep links such as /student/grades open the right page.
      name: "spa-404",
      closeBundle() {
        const dist = path.resolve("dist");
        if (fs.existsSync(path.join(dist, "index.html"))) fs.copyFileSync(path.join(dist, "index.html"), path.join(dist, "404.html"));
      },
    },
  ],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:4000" },
  },
});
