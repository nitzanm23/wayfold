/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/**
 * WayFold: type declarations.
 *
 * Vite and PWA client types, plus the install prompt event that TypeScript does not ship.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
