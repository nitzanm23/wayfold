/**
 * WayFold: screen events.
 *
 * One listener per event type on the screen root: [data-action] clicks, packing checkboxes, the
 * notes and trip filter, keyboard navigation, the inline forms, and dragging activities.
 */

import { showAccountDialog } from "../features/accounts-ui";
import { installApp } from "../features/pwa";
import { applyTheme } from "../features/theme";
import type { createTravelTools } from "../features/travel-tools";
import { openDialog } from "../ui/dialogs";
import { escapeHTML as e } from "../ui/format";
import type { Tab, View } from "../ui/views";
import { showAbout } from "./about";
import { showActivityEditor } from "./activity-editor";
import { exportBackup } from "./backups";
import type { AppContext } from "./context";
import type { createConverter } from "./currency";
import { resetLocal, showProfile } from "./profile";
import { showTripEditor } from "./trip-editor";
import { tripOptions } from "./trip-options";

/** What the events reach besides the app: the travel tools, the backup file input, the converter. */
interface Helpers {
  tools: ReturnType<typeof createTravelTools>;
  fileInput: HTMLInputElement;
  converter: ReturnType<typeof createConverter>;
}

/** Wires every event on the screen root. Called once, at start. */
export function bindEvents(
  app: AppContext,
  { tools, fileInput, converter }: Helpers,
): void {
  app.root.addEventListener("click", (event) => {
    const target = (event.target as Element).closest<HTMLElement>(
      "[data-action]",
    );
    if (!target) return;
    if (!app.session.chosen) {
      event.preventDefault();
      if (target.dataset.action === "entry")
        showAccountDialog(app.activateIdentity, false, true);
      return;
    }
    event.preventDefault();
    const name = target.dataset.action;
    const act = () => {
      if (tools.handle(name, target)) return;
      if (name === "select-trip") app.selectTrip(target.dataset.id!);
      else if (["trips", "discover", "archive"].includes(name ?? "")) {
        app.state.view = name as View;
        app.state.filter = "";
        app.state.mobileMenu = false;
        app.render();
      } else if (name === "new-trip") showTripEditor(app);
      else if (name === "preset") showTripEditor(app, target.dataset.key);
      else if (name === "edit-trip") showTripEditor(app, undefined, true);
      else if (name === "add-activity") showActivityEditor(app);
      else if (name === "edit-activity")
        showActivityEditor(app, target.dataset.id);
      else if (name === "day") {
        app.state.day = target.dataset.day!;
        app.render(`[data-day="${app.state.day}"]`);
        void app.loadWeather();
      } else if (name === "tab") {
        app.state.tab = target.dataset.tab as Tab;
        app.render(`#tab-${app.state.tab}`);
      } else if (name === "theme") {
        const theme =
          document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        if (
          app.mutate((w) => {
            w.profile.theme = theme;
          })
        ) {
          applyTheme(theme);
          app.render('[data-action="theme"]');
        }
      } else if (name === "menu") {
        app.state.mobileMenu = !app.state.mobileMenu;
        app.render(app.state.mobileMenu ? "#sidebar .brand" : ".mobile-menu");
      } else if (name === "profile") showProfile(app);
      else if (name === "export") exportBackup(app);
      else if (name === "import") fileInput.click();
      else if (name === "refresh-weather") void app.loadWeather(true);
      else if (name === "trip-options") tripOptions(app);
      else if (name === "complete-activity") {
        if (
          app.updateTrip((t) => {
            const a = t.activities.find((a) => a.id === target.dataset.id);
            if (a) a.completed = !a.completed;
          })
        )
          app.render(
            `[data-action="complete-activity"][data-id="${CSS.escape(target.dataset.id!)}"]`,
          );
      } else if (name === "remove-packing") {
        if (
          app.updateTrip((t) => {
            t.packing = t.packing.filter((p) => p.id !== target.dataset.id);
          })
        )
          app.render();
      } else if (name === "packing-defaults") {
        const basics = [
          "Passport & travel documents",
          "Comfortable walking shoes",
          "Phone charger & adapter",
          "Personal medication",
          "A light jacket",
          "Reusable water bottle",
        ];
        if (
          app.updateTrip((t) => {
            for (const title of basics)
              if (
                !t.packing.some(
                  (p) => p.title.toLowerCase() === title.toLowerCase(),
                )
              )
                t.packing.push({
                  id: crypto.randomUUID(),
                  title,
                  packed: false,
                });
          })
        )
          app.render();
      } else if (name === "recover") {
        openDialog(
          "Keep your plans safe.",
          "LOCAL DATA RECOVERY",
          /* HTML */ `<p class="dialog-copy">${e(app.state.storageError)}</p>
            <div class="dialog-footer">
              <button class="button outline" id="recovery-export">
                Export current workspace</button
              ><button class="button danger" id="recovery-reset">
                Reset local workspace
              </button>
            </div>`,
        );
        document
          .querySelector("#recovery-export")!
          .addEventListener("click", () => exportBackup(app));
        document
          .querySelector("#recovery-reset")!
          .addEventListener("click", () => resetLocal(app));
      } else if (name === "install") void installApp();
      else if (name === "about") showAbout();
    };
    app.safeNavigate(act);
  });

  app.root.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.packing) {
      if (
        app.updateTrip((t) => {
          const p = t.packing.find((p) => p.id === input.dataset.packing);
          if (p) p.packed = input.checked;
        })
      )
        app.render(
          `input[data-packing="${CSS.escape(input.dataset.packing)}"]`,
        );
    }
  });

  app.root.addEventListener("input", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.id === "trip-notes") app.session.notesDirty = true;
    if (input.id === "trip-filter") {
      const cursor = input.selectionStart;
      app.state.filter = input.value;
      app.render("#trip-filter");
      const field = app.root.querySelector<HTMLInputElement>("#trip-filter");
      if (cursor !== null) field?.setSelectionRange(cursor, cursor);
    }
  });

  app.root.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement;
    if (app.state.mobileMenu) {
      if (event.key === "Escape") {
        event.preventDefault();
        app.state.mobileMenu = false;
        app.render(".mobile-menu");
        return;
      }
      if (event.key === "Tab") {
        const items = [
          ...app.root.querySelectorAll<HTMLElement>(
            "#sidebar a[href],#sidebar button",
          ),
        ].filter((el) => el.getClientRects().length > 0);
        const first = items[0],
          last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
        return;
      }
    }
    if (
      target.matches('[role="tab"]') &&
      ["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)
    ) {
      event.preventDefault();
      app.safeNavigate(() => {
        const tabs = [
          "itinerary",
          "map",
          "budget",
          "packing",
          "notes",
        ] as const;
        const current = tabs.indexOf(app.state.tab);
        app.state.tab =
          event.key === "Home"
            ? "itinerary"
            : event.key === "End"
              ? "notes"
              : tabs[(current + (event.key === "ArrowRight" ? 1 : 4)) % 5]!;
        app.render(`#tab-${app.state.tab}`);
      });
    }
  });

  app.root.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    if (!["packing-form", "notes-form", "convert-form"].includes(form.id))
      return;
    event.preventDefault();
    const data = new FormData(form);
    if (form.id === "packing-form") {
      const title = String(data.get("title")).trim();
      if (
        title &&
        app.updateTrip((t) => {
          t.packing.push({ id: crypto.randomUUID(), title, packed: false });
        })
      )
        app.render("#packing-title");
    } else if (form.id === "notes-form") {
      if (
        app.updateTrip((t) => {
          t.notes = String(data.get("notes"));
        })
      ) {
        app.session.notesDirty = false;
        app.notify("Notes saved.");
      }
    } else void converter.convert(form, data);
  });

  // --- Drag and drop ---
  let draggedId = "";
  app.root.addEventListener("dragstart", (event) => {
    const card = (event.target as Element).closest<HTMLElement>(
      "[data-activity-id]",
    );
    if (card && event.dataTransfer) {
      draggedId = card.dataset.activityId!;
      event.dataTransfer.setData("text/plain", draggedId);
      event.dataTransfer.effectAllowed = "move";
      card.classList.add("dragging");
    }
  });

  app.root.addEventListener("dragover", (event) => {
    if (
      draggedId &&
      (event.target as Element).closest("[data-day],[data-activity-id]")
    )
      event.preventDefault();
  });

  app.root.addEventListener("drop", (event) => {
    const target = (event.target as Element).closest<HTMLElement>(
      "[data-day],[data-activity-id]",
    );
    if (!draggedId || !target) return;
    event.preventDefault();
    const id = draggedId;
    draggedId = "";
    tools.drop(
      id,
      target.dataset.day ?? app.state.day,
      target.dataset.activityId,
    );
  });

  app.root.addEventListener("dragend", () => {
    draggedId = "";
    app.root
      .querySelectorAll(".dragging")
      .forEach((el) => el.classList.remove("dragging"));
  });
}
