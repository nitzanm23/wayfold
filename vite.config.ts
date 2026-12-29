/**
 * WayFold: Vite config.
 *
 * Build settings, the Content-Security-Policy, and the PWA: manifest, icons, and the precached app
 * shell. DEPLOY_BASE sets the base path, such as /wayfold/ on GitHub Pages.
 */

import { createHash } from "node:crypto";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

// --- Content-Security-Policy ---
/**
 * What the app may load: its own files, the forecast, places, and rates it asks for, and the map
 * tiles. Images may also be data: and blob: URLs, for the personal covers kept in IndexedDB.
 * The plugin below adds the inline script's hash to script-src.
 */
const POLICY: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://tile.openstreetmap.org"],
  // Vite inlines the smallest font files as data: URLs.
  "font-src": ["'self'", "data:"],
  "connect-src": [
    "'self'",
    "https://api.open-meteo.com",
    "https://geocoding-api.open-meteo.com",
    "https://api.frankfurter.dev",
  ],
  "worker-src": ["'self'"],
  "manifest-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

/**
 * Adds the policy as a meta tag to the built page. script-src allows the site's own files and the
 * page's inline script (the theme, set before the first paint) by its SHA-256 hash, worked out
 * here, so changing that script cannot break the page. Only in the build: the dev server injects
 * scripts of its own for live reload.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, code]) =>
            `'sha256-${createHash("sha256").update(code!).digest("base64")}'`,
        );
        const policy = Object.entries({
          ...POLICY,
          "script-src": [...POLICY["script-src"]!, ...hashes],
        })
          .map(([name, sources]) => [name, ...sources].join(" "))
          .join("; ");
        return html.replace(
          '<meta charset="UTF-8" />',
          `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        );
      },
    },
  };
}

export default defineConfig({
  base: process.env.DEPLOY_BASE || "/",
  plugins: [
    contentSecurityPolicy(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: [
        "favicon.svg",
        "favicon.ico",
        "apple-touch-icon.png",
        "brand/*.svg",
        "destinations/*.webp",
      ],
      manifest: {
        id: "./",
        name: "WayFold - Your travel workspace",
        short_name: "WayFold",
        description:
          "Make room for adventure. Your itinerary, budget, packing list, and forecast in one thoughtful workspace.",
        theme_color: "#2563eb",
        background_color: "#f6f8fc",
        display: "standalone",
        start_url: "./",
        scope: "./",
        icons: [
          {
            src: "web-app-manifest-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "web-app-manifest-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "web-app-manifest-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2,ico}"],
        // Only the Latin font files are needed offline. Other scripts fall back to system fonts.
        globIgnores: [
          "**/*-{cyrillic,cyrillic-ext,greek,latin-ext,vietnamese}-*.woff2",
        ],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        navigateFallback: "index.html",
        // Files opened directly, such as sitemap.xml, come from the server, not the app shell.
        navigateFallbackDenylist: [/\/[^/?]+\.[^/?]+$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: "es2022", sourcemap: false },
  // Vitest reads this file too. App tests opt into a simulated browser per file.
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
