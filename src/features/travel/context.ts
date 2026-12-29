/**
 * WayFold: travel tools context.
 *
 * What the controller gives the travel tools and their dialogs: the screen state, the owner, and
 * its save and render functions.
 */

import type { Trip } from "../../core/models";
import type { ViewState } from "../../ui/views";

/** The state and actions the travel tools work through. */
export interface TravelContext {
  state: ViewState;
  owner: () => string;
  updateTrip: (change: (trip: Trip) => void) => boolean;
  render: (focus?: string) => void;
  notify: (message: string) => void;
  editActivity: (id: string) => void;
  refreshWeather: () => void;
}

/** The trip open in the planner, from the saved workspace. */
export function currentTrip(ctx: TravelContext): Trip | undefined {
  return ctx.state.workspace.trips.find((t) => t.id === ctx.state.active);
}
