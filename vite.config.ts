import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// base "./" makes the build work from a GitHub Pages project path
// (https://rezarexx.github.io/geoquest-daily/) and from a custom domain root.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});
