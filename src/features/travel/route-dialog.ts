/**
 * WayFold: route dialog.
 *
 * Adds or edits a city on the trip's route, with location search.
 */

import { z } from "zod";
import {
  primaryDays,
  stopSchema,
  tripSchema,
  type Destination,
} from "../../core/models";
import { destinations } from "../../core/destinations";
import {
  openDialog,
  closeDialog,
  showError,
  confirmDialog,
} from "../../ui/dialogs";
import { escapeHTML as e, prettyDate } from "../../ui/format";
import { attachLocationSearch } from "../location-search";
import { currentTrip, type TravelContext } from "./context";

/** The add or edit route city dialog. */
export function openRouteDialog(ctx: TravelContext, editId?: string) {
  const t = currentTrip(ctx);
  if (!t) return;
  const editing = t.stops.find((s) => s.id === editId);
  let selected: Destination | undefined = editing?.destination;
  const available = primaryDays({
    ...t,
    stops: t.stops.filter((s) => s.id !== editId),
  });
  const suggested =
    available.length > 1 ? available[1] : (available[0] ?? t.start);
  const d = openDialog(
    "One trip. A clear route.",
    "DESTINATIONS WITHIN THIS TRIP",
    /* HTML */ `<p class="dialog-copy">
        The trip runs from ${prettyDate(t.start)} to ${prettyDate(t.end)}.
        ${e(t.destination.name)} is your primary destination. Each additional
        city takes selected days within this trip; it is not a separate trip.
      </p>
      <div class="route-stops">
        <div>
          <span
            ><strong>${e(t.destination.name)} · Primary</strong
            ><small
              >${primaryDays(t).length} assigned
              ${primaryDays(t).length === 1 ? "day" : "days"}</small
            ></span
          ><span class="muted">Change in Edit trip</span>
        </div>
        ${[...t.stops]
          .sort((a, b) => a.start.localeCompare(b.start))
          .map(
            (s) =>
              /* HTML */ `<div>
                <span
                  ><strong>${e(s.destination.name)}</strong
                  ><small
                    >${prettyDate(s.start)} - ${prettyDate(s.end)}</small
                  ></span
                >
                <div class="route-stop-actions">
                  <button class="text-button" data-edit-stop="${e(s.id)}">
                    Edit</button
                  ><button
                    class="text-button text-danger"
                    data-remove-stop="${e(s.id)}"
                  >
                    Remove
                  </button>
                </div>
              </div>`,
          )
          .join("")}
      </div>
      <form id="stop-form">
        <h3>${editing ? "Edit destination" : "Add a destination"}</h3>
        <label
          >City<input
            data-location-search
            autocomplete="off"
            placeholder="Search any city"
            value="${editing ? e(editing.destination.name + ", " + editing.destination.country) : ""}"
            required
        /></label>
        <div data-location-results aria-live="polite"></div>
        <div class="preset-chips">
          ${destinations.map((d) => /* HTML */ `<button type="button" class="chip" data-location-preset="${d.key}">${d.label}</button>`).join("")}
        </div>
        <div class="form-columns">
          <label
            >First day<input
              type="date"
              name="start"
              value="${editing?.start ?? suggested}"
              min="${t.start}"
              max="${t.end}"
              required /></label
          ><label
            >Last day<input
              type="date"
              name="end"
              value="${editing?.end ?? suggested}"
              min="${t.start}"
              max="${t.end}"
              required
          /></label>
        </div>
        <p class="form-hint">
          Dates include both first and last day. Additional cities cannot share
          a day, repeat the primary city, or occupy every day of the trip. Keep
          at least one day for ${e(t.destination.name)}. Separate alternative
          trips may use the same dates.
        </p>
        <p id="form-error" class="form-error" role="alert" tabindex="-1"></p>
        <div class="dialog-footer">
          ${editing ? '<button type="button" id="cancel-stop-edit" class="text-button">Cancel edit</button>' : "<span>One city per calendar day.</span>"}<button
            class="button primary"
            type="submit"
          >
            ${editing ? "Save destination" : "Add destination"}
          </button>
        </div>
      </form>`,
    true,
  );
  attachLocationSearch(d, (value) => {
    selected = value;
  });
  d.querySelector("[data-location-search]")!.addEventListener(
    "location-cleared",
    () => {
      selected = undefined;
    },
  );
  d.querySelector("#cancel-stop-edit")?.addEventListener("click", () =>
    openRouteDialog(ctx),
  );
  d.querySelectorAll<HTMLButtonElement>("[data-edit-stop]").forEach((b) =>
    b.addEventListener("click", () => openRouteDialog(ctx, b.dataset.editStop)),
  );
  d.querySelectorAll<HTMLButtonElement>("[data-remove-stop]").forEach((b) =>
    b.addEventListener("click", () => {
      const stop = t.stops.find((s) => s.id === b.dataset.removeStop)!;
      confirmDialog(
        "Remove this destination?",
        `Days assigned to ${stop.destination.name} will return to ${t.destination.name}. Activities and their saved coordinates stay in place; review them if their city changes.`,
        "Remove destination",
        () => {
          if (
            ctx.updateTrip((t) => {
              t.stops = t.stops.filter((s) => s.id !== stop.id);
            })
          ) {
            ctx.render();
            openRouteDialog(ctx);
            ctx.refreshWeather();
            ctx.notify("Destination removed. Activities were kept.");
          }
        },
      );
    }),
  );
  d.querySelector<HTMLFormElement>("#stop-form")!.onsubmit = (event) => {
    event.preventDefault();
    if (!selected) {
      showError("Choose a city from search results or suggestions.");
      return;
    }
    const data = new FormData(event.currentTarget as HTMLFormElement);
    try {
      const stop = stopSchema.parse({
        id: editing?.id ?? crypto.randomUUID(),
        destination: selected,
        start: String(data.get("start")),
        end: String(data.get("end")),
      });
      const stops = editing
        ? t.stops.map((s) => (s.id === editing.id ? stop : s))
        : [...t.stops, stop];
      tripSchema.parse({ ...t, stops });
      if (
        ctx.updateTrip((t) => {
          t.stops = stops;
        })
      ) {
        closeDialog();
        ctx.render();
        ctx.refreshWeather();
        ctx.notify(
          editing
            ? "Destination updated. Review activities on the affected days."
            : "Destination added to your route.",
        );
      }
    } catch (error) {
      showError(
        error instanceof z.ZodError
          ? error.issues[0]!.message
          : "Check the destination dates.",
      );
    }
  };
}
