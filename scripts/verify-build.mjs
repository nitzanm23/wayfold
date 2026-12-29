/**
 * WayFold: build check.
 *
 * Runs after "vite build" (npm run build) and fails the build if the app shell, brand assets,
 * destination photos, font, manifest, or service worker are missing from dist/, or if the
 * Content-Security-Policy would block the page's own inline script.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";

/** @typedef {{ purpose?: string }} ManifestIcon */

// --- Static files ---
const required = [
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "favicon.svg",
  "favicon.ico",
  "apple-touch-icon.png",
  "web-app-manifest-192x192.png",
  "web-app-manifest-512x512.png",
  "web-app-manifest-maskable-512x512.png",
  "og-image.jpg",
  "sitemap.xml",
  "brand/logo.svg",
  "brand/mark.svg",
  "brand/logo-dark.svg",
  "image-sources.json",
];

for (const file of required)
  assert.ok(existsSync(`dist/${file}`), `Missing build asset: ${file}`);

// --- Install manifest and page head ---
const manifest = JSON.parse(readFileSync("dist/manifest.webmanifest", "utf8"));
assert.equal(
  manifest.display,
  "standalone",
  "The app must install as standalone",
);
assert.ok(
  manifest.icons.some(
    (/** @type {ManifestIcon} */ icon) => icon.purpose === "maskable",
  ),
  "The manifest needs a maskable icon",
);

const html = readFileSync("dist/index.html", "utf8");
assert.ok(html.includes("og:image"), "index.html lost its social preview");
assert.ok(
  html.includes("manifest.webmanifest"),
  "index.html lost its manifest link",
);

// --- Content-Security-Policy ---
// Every inline script must be allowed by its hash, and no inline script may run without one.
const policy = html.match(
  /http-equiv="Content-Security-Policy" content="([^"]+)"/,
)?.[1];
assert.ok(policy, "index.html lost its Content-Security-Policy");
assert.doesNotMatch(policy, /'unsafe-eval'|script-src[^;]*'unsafe-inline'/);
for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const hash = createHash("sha256")
    .update(code ?? "")
    .digest("base64");
  assert.ok(
    policy.includes(`'sha256-${hash}'`),
    "The Content-Security-Policy does not allow an inline script",
  );
}

// --- Service worker ---
// The app shell answers page addresses only. Files like sitemap.xml must come from the server.
assert.ok(
  readFileSync("dist/sw.js", "utf8").includes("denylist"),
  "The service worker would answer sitemap.xml with the app shell",
);

// --- Destination photos ---
// Every photo listed in the credits must ship, so the About dialog never links to a missing file.
const sources = JSON.parse(readFileSync("dist/image-sources.json", "utf8"));
// Each photo also ships in 160 px and 640 px widths for thumbnails and cards.
for (const { file } of Object.values(sources))
  for (const name of [
    file,
    file.replace(".webp", "-160.webp"),
    file.replace(".webp", "-640.webp"),
  ])
    assert.ok(
      existsSync(`dist/destinations/${name}`),
      `Missing destination photo: ${name}`,
    );

// --- Font ---
// Manrope is bundled from Fontsource. Without it the app falls back to a system font.
const fonts = readdirSync("dist/assets").filter((file) =>
  file.endsWith(".woff2"),
);
assert.ok(
  fonts.some((file) => file.startsWith("manrope-latin-")),
  "The Manrope font is missing from the build",
);

console.log(
  "Build verified: application shell, Content-Security-Policy, brand assets, destination photos, font, manifest, and service worker.",
);
