/**
 * WayFold: profile.
 *
 * The profile dialog: preferences, switching accounts, signing out, and resetting the local
 * workspace.
 */

import { profileSchema, type Workspace } from "../core/models";
import { signOut } from "../services/accounts";
import { deleteOwnerPhotos } from "../services/photos";
import { saveWorkspace } from "../services/storage";
import { showAccountDialog } from "../features/accounts-ui";
import { applyTheme } from "../features/theme";
import {
  closeDialog,
  confirmDialog,
  profileForm,
  showError,
} from "../ui/dialogs";
import type { AppContext } from "./context";

/** The profile dialog: saves preferences and wires account switching, sign-out, and reset. */
export function showProfile(app: AppContext): void {
  const d = profileForm(app.state.workspace.profile);
  d.querySelector<HTMLFormElement>("#profile-form")!.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget as HTMLFormElement);
      const parsed = profileSchema.safeParse({
        name: String(data.get("name")).trim() || "Traveler",
        homeCurrency: String(data.get("homeCurrency")),
        theme: String(data.get("theme")),
      });
      if (!parsed.success) {
        showError("Please check your preferences.");
        return;
      }
      if (
        app.mutate((w) => {
          w.profile = parsed.data;
        })
      ) {
        applyTheme(parsed.data.theme);
        closeDialog();
        app.render();
        app.notify("Your preferences are saved.");
      }
    },
  );
  d.querySelector("#reset-local")!.addEventListener("click", () =>
    resetLocal(app),
  );
  d.querySelector("#account-switch")!.addEventListener("click", () =>
    showAccountDialog(app.activateIdentity),
  );
  d.querySelector("#account-logout")!.addEventListener("click", () => {
    try {
      signOut();
    } catch {
      /* Do not keep the current workspace visible if session app.session.storage fails. */
    }
    app.requireEntry();
  });
}

/** After confirmation, empties this owner's workspace and deletes their covers. */
export function resetLocal(app: AppContext): void {
  confirmDialog(
    "Reset this local workspace?",
    "This removes your locally saved trips and preferences from this browser. Export a backup first if you want to keep them. Other projects are not affected.",
    "Reset local workspace",
    () => {
      try {
        if (app.session.externalChange) {
          app.notify(
            "Reload before resetting a workspace that changed in another tab.",
          );
          return;
        }
        const empty: Workspace = {
          version: 1,
          trips: [],
          profile: { name: "Traveler", homeCurrency: "ILS", theme: "system" },
        };
        saveWorkspace(app.session.storage, empty);
        app.session.generation++;
        app.session.blocked = false;
        app.session.externalChange = false;
        app.state.workspace = empty;
        app.state.active = "";
        app.state.view = "trips";
        app.state.storageError = "";
        applyTheme("system");
        app.session.weatherGeneration++;
        app.render();
        const owner = app.session.identity.id;
        void deleteOwnerPhotos(owner).catch(() =>
          app.notify(
            "Workspace reset. Photo storage could not be cleared; browser site-data settings can remove it.",
          ),
        );
        app.notify("Local workspace reset.");
      } catch {
        app.notify("This browser is not allowing storage changes.");
      }
    },
    true,
  );
}
