/**
 * WayFold: app context.
 *
 * What the controller shares with the dialogs and handlers it hands work to: the screen state,
 * the session behind it, and the few actions that save, render, and navigate.
 */

import type { Trip, Workspace } from "../core/models";
import type { Identity } from "../services/accounts";
import type { StorageLike } from "../services/storage";
import type { ViewState } from "../ui/views";
import type { ToastAction } from "./toast";

/** Who is using the app and the state of their saved workspace. */
export interface Session {
  identity: Identity;
  /** False until the user signs in or continues as a guest. */
  chosen: boolean;
  storage: StorageLike;
  /** The saved data could not be read, so saving is paused until it is exported or reset. */
  blocked: boolean;
  /** Another tab saved this workspace, so saving here would overwrite newer plans. */
  externalChange: boolean;
  /** Raised when the account or workspace changes, so work that started before is dropped. */
  generation: number;
  /** Raised for each forecast request, so only the newest one is shown. */
  weatherGeneration: number;
  /** The notes have changes that are not saved yet. */
  notesDirty: boolean;
}

/** The state and actions every part of the app works through. */
export interface AppContext {
  root: HTMLElement;
  state: ViewState;
  session: Session;
  /** Applies a change to a copy of the workspace and saves it. False if it was not saved. */
  mutate: (change: (workspace: Workspace) => void) => boolean;
  /** `mutate` for the active trip. */
  updateTrip: (change: (trip: Trip) => void) => boolean;
  render: (focus?: string) => void;
  notify: (message: string, action?: ToastAction) => void;
  selectTrip: (id: string) => void;
  loadWeather: (force?: boolean) => Promise<void>;
  /** Runs a navigation, asking first when the notes have unsaved changes. */
  safeNavigate: (action: () => void) => void;
  /** Returns to the entry screen. */
  requireEntry: () => void;
  /** Opens an identity's own workspace. */
  activateIdentity: (next: Identity) => void;
}
