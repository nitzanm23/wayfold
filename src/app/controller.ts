/**
 * WayFold: app controller.
 *
 * Owns the screen state and the session, and the actions the rest of the app works through:
 * saving, rendering, choosing a trip, loading the forecast, and switching accounts. The dialogs,
 * backups, converter, and screen events are their own modules and reach these through the
 * AppContext. A change is made on a copy and saved first. The screen updates only after the save
 * succeeds.
 */

import { z } from "zod";
import {
  tripDays,
  destinationForDay,
  type Trip,
  type Workspace,
} from "../core/models";
import { createSampleTrip } from "../core/destinations";
import {
  currentIdentity,
  guest,
  scopedStorage,
  workspaceKey,
  type Identity,
} from "../services/accounts";
import { loadWorkspace, saveWorkspace, STORAGE_KEY } from "../services/storage";
import { fetchForecast } from "../services/api";
import { showAccountDialog } from "../features/accounts-ui";
import { createTravelTools } from "../features/travel-tools";
import { applyTheme } from "../features/theme";
import { setupPWA } from "../features/pwa";
import {
  activeTrip,
  renderWorkspace,
  weatherView,
  type Tab,
  type View,
  type ViewState,
} from "../ui/views";
import { closeDialog, confirmDialog, setupDialog } from "../ui/dialogs";
import { asset, todayLocal } from "../ui/format";
import { showActivityEditor } from "./activity-editor";
import { setupImport } from "./backups";
import type { AppContext, Session } from "./context";
import { createConverter } from "./currency";
import { bindEvents } from "./events";
import { createToast } from "./toast";

/**
 * Starts the app: loads the workspace of the saved session (or asks who is using it), then renders
 * and wires every action.
 */
export function startApp(): void {
  // --- State ---
  const root = document.querySelector<HTMLElement>("#app")!;
  const fileInput = document.querySelector<HTMLInputElement>("#import-file")!;
  const savedIdentity = currentIdentity();
  const identity: Identity = savedIdentity ?? guest;
  const storage = scopedStorage(identity.id);
  const loaded = loadWorkspace(storage, createSampleTrip(todayLocal()));
  if (!identity.guest && !loaded.blocked && !storage.getItem(STORAGE_KEY)) {
    loaded.workspace.trips = [];
    loaded.workspace.profile.name = identity.name;
  }

  const state: ViewState = {
    workspace: loaded.workspace,
    active:
      loaded.workspace.trips.find((t) => !t.archived)?.id ??
      loaded.workspace.trips[0]?.id ??
      "",
    day: "",
    tab: "itinerary",
    view: "planner",
    weather: null,
    weatherLoading: false,
    weatherError: "",
    storageError: loaded.error ?? "",
    mobileMenu: false,
    online: navigator.onLine,
    filter: "",
    accountLabel: identity.guest ? "Guest workspace" : identity.email,
  };

  const session: Session = {
    identity,
    chosen: !!savedIdentity,
    storage,
    blocked: loaded.blocked,
    externalChange: false,
    generation: 0,
    weatherGeneration: 0,
    notesDirty: false,
  };

  const toast = createToast();
  const converter = createConverter(root);
  const app: AppContext = {
    root,
    state,
    session,
    mutate,
    updateTrip,
    render,
    notify: toast.notify,
    selectTrip,
    loadWeather,
    safeNavigate,
    requireEntry,
    activateIdentity,
  };
  const tools = createTravelTools({
    state,
    owner: () => session.identity.id,
    updateTrip,
    render,
    notify: toast.notify,
    editActivity: (id) => showActivityEditor(app, id),
    refreshWeather: () => {
      void loadWeather();
    },
  });

  // --- Saving and rendering ---
  /**
   * Applies a change to a copy of the workspace and saves it. The state changes only if the save
   * succeeds.
   */
  function mutate(change: (workspace: Workspace) => void): boolean {
    if (!session.chosen) return false;
    if (
      !session.identity.guest &&
      currentIdentity()?.id !== session.identity.id
    ) {
      requireEntry();
      return false;
    }
    if (session.externalChange) {
      toast.notify(
        "This workspace changed in another tab. Reload before saving to avoid overwriting newer plans.",
      );
      return false;
    }
    if (session.blocked) {
      toast.notify(
        "Local data needs attention. Export a backup, then use Recovery options.",
      );
      return false;
    }
    try {
      const draft = structuredClone(state.workspace);
      change(draft);
      saveWorkspace(session.storage, draft);
      state.workspace = draft;
      state.storageError = "";
      return true;
    } catch (error) {
      const message =
        error instanceof z.ZodError
          ? (error.issues[0]?.message ??
            "These changes are invalid. Please check the details.")
          : "Could not save. Storage may be full or unavailable. Export a backup before continuing.";
      if (!(error instanceof z.ZodError)) state.storageError = message;
      toast.notify(message);
      return false;
    }
  }

  /** `mutate` for the active trip. */
  function updateTrip(change: (trip: Trip) => void): boolean {
    return mutate((workspace) => {
      const trip = workspace.trips.find((t) => t.id === state.active);
      if (!trip) throw new Error("Trip no longer exists.");
      change(trip);
    });
  }

  /** Renders the screen for the current state and keeps the URL fragment and title in sync. */
  function render(focus?: string): void {
    tools.dispose();
    if (!session.chosen) {
      root.innerHTML = /* HTML */ `<main class="welcome-screen">
        <img
          src="${asset("brand/logo.svg")}"
          alt="WayFold"
          width="200"
          height="56"
        />
        <h1>Make room for adventure.</h1>
        <p>Sign in locally or choose guest to open your travel workspace.</p>
        <button class="button primary" data-action="entry">
          Choose how to continue
        </button>
      </main>`;
      document.title = "Welcome | WayFold";
      history.replaceState(null, "", location.pathname + location.search);
      document.body.style.overflow = "";
      return;
    }
    const trip = activeTrip(state);
    if (state.view === "planner" && !trip) state.view = "trips";
    if (trip && !tripDays(trip.start, trip.end).includes(state.day))
      state.day = trip.start;
    const params = new URLSearchParams({ view: state.view });
    if (state.view === "planner" && trip) {
      params.set("trip", trip.id);
      params.set("day", state.day);
      params.set("tab", state.tab);
    }
    history.replaceState(null, "", "#" + params);
    document.title =
      state.view === "planner" && trip
        ? `${trip.destination.name} | WayFold`
        : "WayFold | Make Room for Adventure";
    root.innerHTML = renderWorkspace(state);
    tools.mount(root);
    document.body.style.overflow = state.mobileMenu ? "hidden" : "";
    if (focus) root.querySelector<HTMLElement>(focus)?.focus();
    session.notesDirty = false;
  }

  // --- Navigation ---
  /** Runs a navigation, asking first when the notes have unsaved changes. */
  function safeNavigate(action: () => void): void {
    if (session.notesDirty) {
      confirmDialog(
        "Leave these notes behind?",
        "Your notes have unsaved changes. Save them before switching views, or continue without saving.",
        "Continue without saving",
        () => {
          session.notesDirty = false;
          action();
        },
      );
    } else action();
  }

  /** Opens a trip in the planner on its first day. */
  function selectTrip(id: string): void {
    state.active = id;
    state.view = "planner";
    state.day = "";
    state.tab = "itinerary";
    state.mobileMenu = false;
    state.weather = null;
    state.weatherError = "";
    render();
    void loadWeather();
  }

  // --- Live data ---
  /** Loads the forecast for the selected day's city. A newer request wins over an older one. */
  async function loadWeather(force = false): Promise<void> {
    const trip = activeTrip(state);
    if (!session.chosen || !trip || state.view !== "planner") return;
    const generation = ++session.weatherGeneration;
    state.weather = null;
    state.weatherLoading = true;
    state.weatherError = "";
    const panel = root.querySelector("#weather-content");
    if (panel) panel.innerHTML = weatherView(state, trip);
    try {
      const result = await fetchForecast(
        destinationForDay(trip, state.day),
        force,
      );
      if (generation !== session.weatherGeneration) return;
      state.weather = result;
    } catch (error) {
      if (generation !== session.weatherGeneration) return;
      state.weatherError =
        error instanceof Error
          ? error.message
          : "The weather service is unavailable. Retry when you’re online.";
    } finally {
      if (generation === session.weatherGeneration) {
        state.weatherLoading = false;
        const target = root.querySelector("#weather-content");
        if (target && activeTrip(state)?.id === trip.id)
          target.innerHTML = weatherView(state, trip);
      }
    }
  }

  // --- Accounts ---
  /** Drops the work and messages of the session that is ending. */
  function endSession(): void {
    closeDialog();
    session.generation++;
    session.weatherGeneration++;
    converter.cancel();
    toast.dismiss();
  }

  /** Returns to the entry screen when the session ends or changes in another tab. */
  function requireEntry(): void {
    endSession();
    session.chosen = false;
    session.notesDirty = false;
    render();
    showAccountDialog(activateIdentity, false, true);
  }

  /** Switches to an identity's own workspace and resets the screen state. */
  function activateIdentity(next: Identity): void {
    endSession();
    tools.dispose();
    session.chosen = true;
    session.identity = next;
    session.storage = scopedStorage(next.id);
    let existing: string | null = null;
    try {
      existing = session.storage.getItem(STORAGE_KEY);
    } catch {
      /* loadWorkspace reports unavailable storage. */
    }
    const loaded = loadWorkspace(
      session.storage,
      createSampleTrip(todayLocal()),
    );
    if (existing === null && !loaded.blocked && !next.guest) {
      loaded.workspace.trips = [];
      loaded.workspace.profile.name = next.name;
    }
    state.workspace = loaded.workspace;
    state.accountLabel = next.guest ? "Guest workspace" : next.email;
    state.active = state.workspace.trips[0]?.id ?? "";
    state.day = "";
    state.tab = "itinerary";
    state.view = state.active ? "planner" : "trips";
    state.weather = null;
    state.weatherLoading = false;
    state.weatherError = "";
    state.storageError = loaded.error ?? "";
    state.mobileMenu = false;
    session.blocked = loaded.blocked;
    session.externalChange = false;
    session.notesDirty = false;
    if (!session.blocked)
      try {
        saveWorkspace(session.storage, state.workspace);
      } catch {
        state.storageError = "This browser could not save the workspace.";
      }
    applyTheme(state.workspace.profile.theme);
    render();
    void loadWeather();
  }

  // --- Window events ---
  window.addEventListener("online", () => {
    state.online = true;
    if (!session.notesDirty) render();
    void loadWeather();
  });

  window.addEventListener("offline", () => {
    state.online = false;
    if (!session.notesDirty) render();
    toast.notify("You’re offline. Saved trips are still here.");
  });

  window.addEventListener("beforeunload", (event) => {
    if (session.notesDirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  window.addEventListener("focus", () => {
    if (
      session.chosen &&
      !session.identity.guest &&
      currentIdentity()?.id !== session.identity.id
    )
      requireEntry();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === workspaceKey(session.identity.id) || event.key === null) {
      session.externalChange = true;
      toast.notify(
        "Your workspace changed in another tab. Reload before editing to protect the latest version.",
      );
    }
  });

  matchMedia("(max-width:760px)").addEventListener("change", () => {
    const draft = root.querySelector<HTMLTextAreaElement>("#trip-notes")?.value;
    const dirty = session.notesDirty;
    state.mobileMenu = false;
    render();
    const field = root.querySelector<HTMLTextAreaElement>("#trip-notes");
    if (field && draft !== undefined) field.value = draft;
    session.notesDirty = dirty;
  });

  // --- Start ---
  /** Restores the view, trip, day, and tab from the URL fragment. */
  function readRoute(): void {
    const params = new URLSearchParams(location.hash.slice(1));
    const view = params.get("view");
    if (view && ["planner", "trips", "discover", "archive"].includes(view))
      state.view = view as View;
    if (state.workspace.trips.some((t) => t.id === params.get("trip")))
      state.active = params.get("trip")!;
    state.day = params.get("day") ?? "";
    const tab = params.get("tab") ?? params.get("view");
    if (tab && ["itinerary", "map", "budget", "packing", "notes"].includes(tab))
      state.tab = tab as Tab;
  }

  bindEvents(app, { tools, fileInput, converter });
  setupImport(app, fileInput);
  readRoute();
  setupDialog();
  applyTheme(state.workspace.profile.theme);
  render();
  if (session.chosen && !session.blocked) {
    try {
      saveWorkspace(session.storage, state.workspace);
    } catch {
      state.storageError =
        "Local storage is unavailable. Export a backup to keep your plans.";
      render();
    }
  }

  void loadWeather();
  setupPWA(toast.notify);
  if (!savedIdentity) showAccountDialog(activateIdentity, false, true);
}
