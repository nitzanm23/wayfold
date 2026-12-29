/**
 * WayFold: backups and calendar.
 *
 * Exports the workspace with its personal covers, imports a backup as separate copies, and
 * downloads the itinerary as an .ics file.
 */

import { z } from "zod";
import { cloneTrip, destinationForDay } from "../core/models";
import { calendarFor } from "../services/calendar";
import {
  deletePhoto,
  exportPhotos,
  importPhoto,
  photoBackupSchema,
} from "../services/photos";
import { parseBackup, STORAGE_KEY } from "../services/storage";
import { confirmDialog } from "../ui/dialogs";
import { downloadJSON } from "../ui/format";
import { activeTrip } from "../ui/views";
import type { AppContext } from "./context";

/**
 * Downloads trips, preferences, and covers as JSON. Invalid saved data is exported raw for
 * repair.
 */
export function exportBackup(app: AppContext): void {
  if (app.session.blocked) {
    try {
      const raw = app.session.storage.getItem(STORAGE_KEY);
      if (raw === null)
        throw new Error("No saved data is available to export.");
      const url = URL.createObjectURL(
        new Blob([raw], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "wayfold-saved-data-for-repair.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      app.notify(
        "Original saved data exported for repair. Personal photos remain on this device.",
      );
    } catch {
      app.notify(
        "This browser could not read the original saved data. No records were changed.",
      );
    }
    return;
  }
  if (app.session.notesDirty) {
    app.notify("Save your notes before exporting a backup.");
    return;
  }
  const snapshot = structuredClone(app.state.workspace),
    owner = app.session.identity.id;
  void exportPhotos(
    owner,
    snapshot.trips.flatMap((t) => (t.coverPhoto ? [t.coverPhoto] : [])),
  )
    .then((photos) => {
      const bundle = { ...snapshot, photos };
      if (
        new TextEncoder().encode(JSON.stringify(bundle, null, 2)).byteLength >
        30000000
      )
        throw new Error(
          "This backup is too large. Remove some personal covers before exporting.",
        );
      downloadJSON(bundle, "wayfold-backup.json");
      app.notify(
        "Trips, preferences, and personal photos exported. Passwords are not included.",
      );
    })
    .catch((error) =>
      app.notify(
        error instanceof Error
          ? error.message
          : "Could not export the photo backup.",
      ),
    );
}

/** Downloads the itinerary as an .ics file. */
export function exportCalendar(app: AppContext): void {
  const trip = activeTrip(app.state);
  if (!trip) return;
  try {
    if (!trip.activities.length) {
      app.notify("Add an activity before exporting a calendar.");
      return;
    }
    const content = calendarFor(trip);
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/calendar;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "wayfold-itinerary.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    app.notify(
      trip.activities.every((a) => destinationForDay(trip, a.date).timezone)
        ? "Calendar exported with destination timezone."
        : "Calendar exported. Some destinations have no timezone. Those event times are local to your calendar.",
    );
  } catch (error) {
    app.notify(
      error instanceof Error ? error.message : "Calendar export failed.",
    );
  }
}

/**
 * Imports the backup chosen in the file input. Its trips and covers are added as separate copies,
 * after confirmation, and nothing is kept if a step fails.
 */
export function setupImport(
  app: AppContext,
  fileInput: HTMLInputElement,
): void {
  fileInput.addEventListener("change", () => {
    void (async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const importContext = app.session.generation;
      try {
        if (file.size > 30000000)
          throw new Error("Choose a backup smaller than 30 MB.");
        const text = await file.text();
        if (importContext !== app.session.generation)
          throw new Error("The workspace changed. Choose the backup again.");
        const trips = parseBackup(text);
        if (!trips.length) throw new Error("This backup contains no trips.");
        if (app.state.workspace.trips.length + trips.length > 200)
          throw new Error(
            "Import would exceed the limit of 200 trips. Remove or export some trips first.",
          );
        const payload = JSON.parse(text) as { photos?: unknown };
        const photos = z
          .array(photoBackupSchema)
          .max(200)
          .parse(payload.photos ?? []);
        if (new Set(photos.map((p) => p.id)).size !== photos.length)
          throw new Error("This backup contains duplicate photo identifiers.");
        const photoIds = new Map(
          photos.map((p) => [p.id, crypto.randomUUID()]),
        );
        const copies = trips.map((t) => {
          const copy = cloneTrip(t);
          copy.name = t.name;
          if (t.coverPhoto && photoIds.has(t.coverPhoto))
            copy.coverPhoto = photoIds.get(t.coverPhoto)!;
          else delete copy.coverPhoto;
          return copy;
        });
        confirmDialog(
          "Bring these adventures along?",
          `Import ${copies.length} trips? They will be added as separate copies; your current trips and preferences will be preserved.`,
          "Import trips",
          () => {
            const owner = app.session.identity.id;
            void (async () => {
              const added: string[] = [];
              try {
                for (const photo of photos) {
                  const id = photoIds.get(photo.id)!;
                  await importPhoto(owner, id, photo.data);
                  added.push(id);
                }
                if (
                  owner !== app.session.identity.id ||
                  importContext !== app.session.generation
                )
                  throw new Error(
                    "The active account changed. Retry the import.",
                  );
                if (
                  !app.mutate((w) => {
                    w.trips.push(...copies);
                  })
                )
                  throw new Error("Workspace could not be saved.");
                if (copies[0]) app.selectTrip(copies[0].id);
                else app.render();
                app.notify(
                  `${copies.length} adventures and their photos imported.`,
                );
              } catch (error) {
                await Promise.all(
                  added.map((id) => deletePhoto(owner, id).catch(() => {})),
                );
                app.notify(
                  error instanceof Error
                    ? error.message
                    : "Import failed. Current trips were preserved.",
                );
              }
            })();
          },
        );
      } catch (error) {
        app.notify(
          error instanceof z.ZodError
            ? "This backup contains invalid trip data. Nothing was changed."
            : error instanceof Error
              ? error.message
              : "Could not import this file.",
        );
      } finally {
        fileInput.value = "";
      }
    })();
  });
}
