/**
 * WayFold: move dialog.
 *
 * Sends an activity to another day of the trip.
 */

import { tripDays, moveActivity } from "../../core/models";
import { openDialog, closeDialog } from "../../ui/dialogs";
import { escapeHTML as e, prettyDate } from "../../ui/format";
import { currentTrip, type TravelContext } from "./context";

/** The move-to-day dialog for an activity. */
export function openMoveDialog(ctx: TravelContext, id: string) {
  const t = currentTrip(ctx);
  if (!t) return;
  const a = t.activities.find((a) => a.id === id);
  if (!a) return;
  const d = openDialog(
    "Make room for a change of plan.",
    "MOVE ACTIVITY",
    /* HTML */ `<form id="move-form">
      <p class="dialog-copy">${e(a.title)}</p>
      <label
        >Move to day<select name="day">
          ${tripDays(t.start, t.end)
            .map(
              (day) =>
                /* HTML */ `<option
                  value="${day}"
                  ${day === a.date ? "selected" : ""}
                >
                  ${prettyDate(day, { weekday: "long", month: "short", day: "numeric" })}
                </option>`,
            )
            .join("")}
        </select></label
      >
      <p class="form-hint">
        The scheduled time stays the same. You can edit it separately.
      </p>
      <button class="button primary full">Move activity</button>
    </form>`,
  );
  d.querySelector<HTMLFormElement>("#move-form")!.onsubmit = (event) => {
    event.preventDefault();
    const day = String(
      new FormData(event.currentTarget as HTMLFormElement).get("day"),
    );
    if (
      ctx.updateTrip((trip) => {
        Object.assign(trip, moveActivity(trip, id, day, 1000));
      })
    ) {
      ctx.state.day = day;
      closeDialog();
      ctx.render();
      ctx.refreshWeather();
      ctx.notify("Activity moved.");
    }
  };
}
