/**
 * WayFold: activity editor.
 *
 * The new or edit activity dialog, with the optional map pin picker and undo after removing.
 */

import {
  activitySchema,
  destinationForDay,
  orderedActivities,
  saveActivity,
} from "../core/models";
import { activityForm, closeDialog, showError } from "../ui/dialogs";
import { activeTrip } from "../ui/views";
import type { AppContext } from "./context";

/** The new or edit activity dialog, with the optional map pin picker. */
export function showActivityEditor(app: AppContext, id?: string): void {
  const trip = activeTrip(app.state);
  if (!trip) return;
  const existing = trip.activities.find((a) => a.id === id);
  const d = activityForm(trip, app.state.day, existing);
  let pickerCleanup: (() => void) | undefined;
  d.querySelector("#pick-location")!.addEventListener("click", () => {
    const container = d.querySelector<HTMLElement>("#activity-map")!;
    container.hidden = false;
    void import("../features/map")
      .then((module) => {
        if (!d.open || !container.isConnected) return;
        pickerCleanup?.();
        pickerCleanup = module.mountPicker(
          container,
          destinationForDay(
            trip,
            d.querySelector<HTMLSelectElement>('select[name="date"]')!.value,
          ),
          (lat, lng) => {
            (
              d.querySelector('input[name="latitude"]') as HTMLInputElement
            ).value = String(lat);
            (
              d.querySelector('input[name="longitude"]') as HTMLInputElement
            ).value = String(lng);
          },
          (() => {
            const lat = d.querySelector<HTMLInputElement>(
              'input[name="latitude"]',
            )!.value;
            const lng = d.querySelector<HTMLInputElement>(
              'input[name="longitude"]',
            )!.value;
            return lat.trim() &&
              lng.trim() &&
              Number.isFinite(Number(lat)) &&
              Number.isFinite(Number(lng)) &&
              Math.abs(Number(lat)) <= 90 &&
              Math.abs(Number(lng)) <= 180
              ? { latitude: Number(lat), longitude: Number(lng) }
              : existing?.place;
          })(),
        );
      })
      .catch(() =>
        showError(
          "The map is unavailable. You can enter coordinates directly.",
        ),
      );
  });
  d.addEventListener("close", () => pickerCleanup?.(), { once: true });
  d.addEventListener("dialogdispose", () => pickerCleanup?.(), {
    once: true,
  });
  d.querySelector<HTMLFormElement>("#activity-form")!.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const parsed = activitySchema.safeParse({
        id: existing?.id ?? crypto.randomUUID(),
        title: String(data.get("title")),
        date: String(data.get("date")),
        time: String(data.get("time")),
        category: String(data.get("category")),
        cost: Number(data.get("cost")),
        notes: String(data.get("notes")),
        completed: existing?.completed ?? false,
        order:
          existing?.order ??
          orderedActivities(trip, String(data.get("date"))).length,
        place:
          String(data.get("latitude")).trim() ||
          String(data.get("longitude")).trim()
            ? {
                latitude: String(data.get("latitude")).trim()
                  ? Number(data.get("latitude"))
                  : NaN,
                longitude: String(data.get("longitude")).trim()
                  ? Number(data.get("longitude"))
                  : NaN,
                label: String(data.get("placeLabel")),
              }
            : undefined,
      });
      if (!parsed.success) {
        showError(
          parsed.error.issues[0]?.message ?? "Check the activity details.",
        );
        return;
      }
      if (
        app.updateTrip((t) => {
          Object.assign(t, saveActivity(t, parsed.data));
        })
      ) {
        closeDialog();
        app.state.day = parsed.data.date;
        app.render();
        app.notify(
          existing ? "Plan updated." : "A new memory on your itinerary.",
        );
      }
    },
  );
  d.querySelector("#remove-activity")?.addEventListener("click", () => {
    if (!existing) return;
    if (
      app.updateTrip((t) => {
        t.activities = t.activities.filter((a) => a.id !== existing.id);
      })
    ) {
      closeDialog();
      app.render();
      app.notify("Activity removed.", {
        label: "Undo",
        run: () => {
          if (
            app.mutate((workspace) => {
              const original = workspace.trips.find((t) => t.id === trip.id);
              if (original) original.activities.push(existing);
            })
          )
            app.render();
        },
      });
    }
  });
}
