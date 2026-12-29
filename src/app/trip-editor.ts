/**
 * WayFold: trip editor.
 *
 * The new or edit trip dialog, with destination search and the suggested cities.
 */

import { checkTripEdit, tripSchema } from "../core/models";
import { presetDestination } from "../core/destinations";
import { searchCities } from "../services/api";
import { closeDialog, showError, tripForm } from "../ui/dialogs";
import { escapeHTML as e } from "../ui/format";
import { icon } from "../ui/icons";
import { activeTrip } from "../ui/views";
import type { AppContext } from "./context";

/** The new or edit trip dialog, with destination search. */
export function showTripEditor(
  app: AppContext,
  preset?: string,
  edit = false,
): void {
  const trip = edit ? activeTrip(app.state) : undefined;
  let selected =
    trip?.destination ?? (preset ? presetDestination(preset) : undefined);
  const dialog = tripForm(trip, preset);
  const form = dialog.querySelector<HTMLFormElement>("#trip-form")!;
  const input = dialog.querySelector<HTMLInputElement>("#destination-search")!;
  const results = dialog.querySelector<HTMLElement>("#destination-results")!;
  let timer: ReturnType<typeof setTimeout>,
    controller: AbortController | undefined;
  const choose = (key: string) => {
    controller?.abort();
    clearTimeout(timer);
    selected = presetDestination(key);
    if (selected) {
      input.value = selected.name + ", " + selected.country;
      results.innerHTML = /* HTML */ `<p class="selected-destination">
        ${icon("check")}Destination selected
      </p>`;
      const cover = form.querySelector<HTMLInputElement>(
        `input[name="cover"][value="${key}"]`,
      );
      if (cover) cover.checked = true;
    }
  };
  dialog
    .querySelectorAll<HTMLButtonElement>("[data-city-preset]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        choose(button.dataset.cityPreset!),
      ),
    );
  input.addEventListener("input", () => {
    selected = undefined;
    controller?.abort();
    clearTimeout(timer);
    const query = input.value.trim();
    results.textContent =
      query.length < 2
        ? "Type at least two characters."
        : "Searching destinations…";
    if (query.length < 2) return;
    controller = new AbortController();
    const current = controller;
    timer = setTimeout(() => {
      void searchCities(query, current.signal)
        .then((items) => {
          if (current.signal.aborted || !dialog.open || !form.isConnected)
            return;
          results.innerHTML = items.length
            ? items
                .map(
                  (d, i) =>
                    /* HTML */ `<button
                      type="button"
                      class="city-result"
                      data-result="${i}"
                    >
                      ${icon("pin")}<span
                        ><strong>${e(d.name)}</strong
                        ><small
                          >${e(d.country)} · ${d.latitude.toFixed(2)},
                          ${d.longitude.toFixed(2)}</small
                        ></span
                      >
                    </button>`,
                )
                .join("")
            : "No destinations found. Try another spelling.";
          results
            .querySelectorAll<HTMLButtonElement>("[data-result]")
            .forEach((button) =>
              button.addEventListener("click", () => {
                selected = items[Number(button.dataset.result)];
                input.value = selected!.name + ", " + selected!.country;
                results.innerHTML = /* HTML */ `<p class="selected-destination">
                  ${icon("check")}Destination selected
                </p>`;
              }),
            );
        })
        .catch(() => {
          if (!current.signal.aborted && dialog.open && form.isConnected)
            results.textContent =
              "Search is unavailable. Retry online or choose a suggested destination.";
        });
    }, 350);
  });
  dialog.addEventListener(
    "close",
    () => {
      controller?.abort();
      clearTimeout(timer);
    },
    { once: true },
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selected) {
      showError("Select a destination from the results or suggestions.");
      return;
    }
    const data = new FormData(form);
    const parsed = tripSchema.safeParse({
      ...trip,
      id: trip?.id ?? crypto.randomUUID(),
      name: String(data.get("name")),
      destination: selected,
      start: String(data.get("start")),
      end: String(data.get("end")),
      budget: Number(data.get("budget")),
      currency:
        data.get("currency") === null
          ? trip?.currency
          : String(data.get("currency")),
      travelers: Number(data.get("travelers")),
      cover: String(data.get("cover")),
      activities: trip?.activities ?? [],
      sample: false,
    });
    if (!parsed.success) {
      showError(
        parsed.error.issues[0]?.message ?? "Please check the trip details.",
      );
      return;
    }
    if (trip) {
      try {
        checkTripEdit(trip, parsed.data);
      } catch (error) {
        showError(
          error instanceof Error ? error.message : "Check the currency.",
        );
        return;
      }
    }
    if (
      app.mutate((workspace) => {
        if (trip)
          workspace.trips = workspace.trips.map((t) =>
            t.id === trip.id ? parsed.data : t,
          );
        else workspace.trips.push(parsed.data);
      })
    ) {
      closeDialog();
      app.selectTrip(parsed.data.id);
      app.notify(trip ? "Adventure updated." : "Your next chapter is ready.");
    }
  });
}
