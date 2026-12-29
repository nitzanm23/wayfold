/**
 * WayFold: travel tools.
 *
 * Route stops, paid expenses, reordering activities (drag and drop, or the up and down buttons),
 * moving them between days, and personal covers. Each dialog is its own module in travel/; this
 * one mounts the screen's map and photos and runs the actions.
 */

import { moveActivity, orderedActivities } from "../core/models";
import { hydratePhotos, releasePhotoURLs } from "../services/photos";
import { currentTrip, type TravelContext } from "./travel/context";
import { openCoverDialog } from "./travel/cover-dialog";
import { openExpenseDialog } from "./travel/expense-dialog";
import { openMoveDialog } from "./travel/move-dialog";
import { openRouteDialog } from "./travel/route-dialog";

// --- Travel tools ---
/** Route stops, expenses, activity moves, and custom covers, with their dialogs. */
export function createTravelTools(ctx: TravelContext) {
  let cleanup: (() => void) | undefined;
  let generation = 0;
  const trip = () => currentTrip(ctx);

  // --- Screen lifecycle ---
  /** Cancels pending work of the current screen and releases its maps and photo URLs. */
  function dispose() {
    generation++;
    cleanup?.();
    cleanup = undefined;
    releasePhotoURLs();
  }

  /** Fills in photos and loads the map for a newly rendered screen. */
  function mount(root: HTMLElement) {
    const gen = generation;
    void hydratePhotos(root, ctx.owner());
    const current = trip(),
      container = root.querySelector<HTMLElement>("#trip-map");
    if (current && container) {
      void import("./map")
        .then((module) => {
          if (gen !== generation || !container.isConnected) return;
          cleanup = module.mountTripMap(
            container,
            current,
            ctx.state.day,
            ctx.editActivity,
          );
        })
        .catch(() => {
          const status = root.querySelector("[data-map-status]");
          if (status)
            status.textContent =
              "The map could not load. Try again when connected.";
        });
    }
  }

  // --- Dialogs ---
  // --- Actions ---
  /**
   * Runs a travel-tool action from the controller. Returns false if the action is not one of them.
   */
  function handle(name: string | undefined, target: HTMLElement): boolean {
    if (name === "route") openRouteDialog(ctx);
    else if (name === "add-expense") openExpenseDialog(ctx);
    else if (name === "edit-expense") openExpenseDialog(ctx, target.dataset.id);
    else if (name === "move-activity") openMoveDialog(ctx, target.dataset.id!);
    else if (name === "custom-cover") openCoverDialog(ctx);
    else if (name === "activity-up" || name === "activity-down") {
      const t = trip();
      if (t) {
        const items = orderedActivities(t, ctx.state.day),
          index = items.findIndex((a) => a.id === target.dataset.id);
        if (
          ctx.updateTrip((t) =>
            Object.assign(
              t,
              moveActivity(
                t,
                target.dataset.id!,
                ctx.state.day,
                index + (name === "activity-up" ? -1 : 1),
              ),
            ),
          )
        )
          ctx.render(
            `[data-action="move-activity"][data-id="${CSS.escape(target.dataset.id!)}"]`,
          );
      }
    } else return false;
    return true;
  }

  /** Places a dragged activity on a day, before another activity or at the end. */
  function drop(id: string, day: string, before?: string) {
    const t = trip();
    if (!t || before === id) return;
    const list = orderedActivities(t, day).filter((a) => a.id !== id),
      index = before ? list.findIndex((a) => a.id === before) : list.length;
    if (
      ctx.updateTrip((t) =>
        Object.assign(
          t,
          moveActivity(t, id, day, index < 0 ? list.length : index),
        ),
      )
    ) {
      ctx.state.day = day;
      ctx.render();
      ctx.refreshWeather();
      ctx.notify("Activity order updated. Scheduled times are unchanged.");
    }
  }

  return { dispose, mount, handle, drop };
}
