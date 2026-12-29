/**
 * WayFold: About dialog.
 *
 * Data and privacy, the services the app calls, and the photo credits.
 */

import { openDialog } from "../ui/dialogs";
import { asset } from "../ui/format";
import { icon } from "../ui/icons";

/** The About dialog: data and privacy, sources, and photo credits. */
export function showAbout(): void {
  openDialog(
    "Made for the journey.",
    "WAYFOLD · VERSION 1.0.0",
    /* HTML */ `<div class="about-content">
      <img
        src="${asset("")}brand/logo.svg"
        width="196"
        height="55"
        alt="WayFold"
      />
      <p>
        A portfolio demonstration built by
        <a
          class="footer-credit"
          href="https://nm-dev.com"
          target="_blank"
          rel="noopener noreferrer"
          >${icon("code")}&nbsp;NM Dev</a
        >
        with Vite and TypeScript.
      </p>
      <h3>Your data, your device</h3>
      <p>
        Accounts and passwords are local demonstrations stored in this browser.
        There is no online app.session.identity verification, analytics or cloud
        sync. Your itinerary, notes, and profile stay here. Destination searches
        and coordinates go to Open-Meteo; currency pairs go to Frankfurter.
        Opening a map requests tiles from OpenStreetMap and exposes the viewed
        map area to that provider. Export a backup before moving devices.
      </p>
      <h3>Data & photography</h3>
      <p>
        Weather and geocoding by
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer"
          >Open-Meteo</a
        >; location data from
        <a href="https://www.geonames.org/" target="_blank" rel="noreferrer"
          >GeoNames</a
        >. Reference exchange rates by
        <a href="https://frankfurter.dev/" target="_blank" rel="noreferrer"
          >Frankfurter</a
        >. Forecasts are estimates; rates may differ from your bank.
      </p>
      <p>
        Destination and regional inspiration photos from Unsplash. Each cover is
        decorative inspiration; it is not a verified photograph of your exact
        itinerary.
        <a
          href="${asset("image-sources.json")}"
          target="_blank"
          rel="noreferrer"
          >View image sources</a
        >.
      </p>
      <h3>Offline, with context</h3>
      <p>
        After the app has loaded and its service worker is ready, saved trips
        can be opened and edited offline. Weather and rates need a connection
        for fresh information. Saved responses show their retrieval time.
      </p>
      <h3>Install on your device</h3>
      <p>
        Chrome and Edge: use Install app when available. On iPhone or iPad: open
        in Safari, tap Share, then Add to Home Screen. Availability depends on
        your browser.
      </p>
    </div>`,
  );
}
