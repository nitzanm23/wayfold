/**
 * WayFold: trip options.
 *
 * The housekeeping dialog for the open trip: duplicate, calendar, print, archive, and delete.
 */

import { cloneTrip } from "../core/models";
import { closeDialog, confirmDialog, openDialog } from "../ui/dialogs";
import { icon } from "../ui/icons";
import { activeTrip } from "../ui/views";
import { exportCalendar } from "./backups";
import type { AppContext } from "./context";

/** The trip options dialog: duplicate, calendar, print, archive, and delete. */
export function tripOptions(app: AppContext): void {
  const trip = activeTrip(app.state);
  if (!trip) return;
  const d = openDialog(
    "A little housekeeping.",
    "YOUR ADVENTURE, YOUR WAY",
    /* HTML */ `<div class="options-list">
      <button data-option="duplicate">
        ${icon("copy")}Duplicate adventure<span
          >A fresh copy of every plan</span
        ></button
      ><button data-option="calendar">
        ${icon("calendar")}Export to calendar<span
          >Download your activities as an .ics file</span
        ></button
      ><button data-option="print">
        ${icon("download")}Print itinerary / save PDF<span
          >A clean copy for the road</span
        ></button
      ><button data-option="archive">
        ${icon("archive")}${trip.archived ? "Restore adventure" : "Archive adventure"}<span
          >Keep the memories without the clutter</span
        ></button
      ><button data-option="delete" class="text-danger">
        ${icon("trash")}Delete adventure<span
          >Remove this trip from your workspace</span
        >
      </button>
    </div>`,
  );
  d.querySelectorAll<HTMLButtonElement>("[data-option]").forEach((button) =>
    button.addEventListener("click", () => {
      const option = button.dataset.option;
      closeDialog();
      if (option === "duplicate") {
        const copy = cloneTrip(trip);
        if (
          app.mutate((w) => {
            w.trips.push(copy);
          })
        ) {
          app.selectTrip(copy.id);
          app.notify("Adventure duplicated.");
        }
      } else if (option === "calendar") exportCalendar(app);
      else if (option === "print") {
        app.state.tab = "itinerary";
        app.render();
        window.print();
      } else if (option === "archive") {
        if (
          app.updateTrip((t) => {
            t.archived = !t.archived;
          })
        ) {
          app.state.view = trip.archived ? "trips" : "archive";
          app.render();
          app.notify(
            trip.archived ? "Adventure restored." : "Adventure archived.",
          );
        }
      } else if (option === "delete")
        confirmDialog(
          "Delete this adventure?",
          `“${trip.name}” and its activities will be removed from this browser. You can undo immediately after deleting.`,
          "Delete adventure",
          () => {
            if (
              app.mutate((w) => {
                w.trips = w.trips.filter((t) => t.id !== trip.id);
              })
            ) {
              app.state.active =
                app.state.workspace.trips.find((t) => !t.archived)?.id ?? "";
              app.state.view = "trips";
              app.session.weatherGeneration++;
              app.render();
              app.notify("Adventure deleted.", {
                label: "Undo",
                run: () => {
                  if (
                    app.mutate((w) => {
                      w.trips.push(trip);
                    })
                  )
                    app.selectTrip(trip.id);
                },
              });
            }
          },
          true,
        );
    }),
  );
}
