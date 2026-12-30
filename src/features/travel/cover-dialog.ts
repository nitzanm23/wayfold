/**
 * WayFold: cover dialog.
 *
 * Uploads a personal trip cover or restores the destination photo.
 */

import { preparePhoto, savePhoto, deletePhoto } from "../../services/photos";
import { openDialog, closeDialog, showError } from "../../ui/dialogs";
import { currentTrip, type TravelContext } from "./context";

/** The personal cover upload dialog. */
export function openCoverDialog(ctx: TravelContext) {
  const t = currentTrip(ctx);
  if (!t) return;
  const d = openDialog(
    "A cover that feels like your trip.",
    "YOUR OWN PHOTOGRAPH",
    /* HTML */ `<form id="photo-form">
      <label
        >Choose a photo<input
          name="cover"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
      /></label>
      <p class="form-hint">
        JPEG, PNG, or WebP, up to 10 MB and 40 megapixels. Images are resized
        and stored on this device in IndexedDB.
      </p>
      <p id="form-error" role="alert" tabindex="-1" class="form-error"></p>
      <div class="dialog-footer">
        ${t.coverPhoto ? '<button type="button" id="remove-cover" class="text-button">Use destination cover</button>' : "<span>Only on this device.</span>"}<button
          class="button primary"
        >
          Save photo
        </button>
      </div>
    </form>`,
  );
  d.querySelector<HTMLFormElement>("#photo-form")!.onsubmit = (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const file = new FormData(form).get("cover");
    if (!(file instanceof File) || !file.size) return;
    const button = form.querySelector<HTMLButtonElement>(
      'button[type="submit"],button.primary',
    )!;
    button.disabled = true;
    const owner = ctx.owner(),
      tripId = t.id;
    void preparePhoto(file)
      .then(async (blob) => {
        const id = crypto.randomUUID();
        await savePhoto(owner, id, blob);
        if (
          !d.open ||
          !form.isConnected ||
          ctx.owner() !== owner ||
          currentTrip(ctx)?.id !== tripId
        ) {
          await deletePhoto(owner, id);
          return;
        }
        if (
          ctx.updateTrip((t) => {
            t.coverPhoto = id;
          })
        ) {
          closeDialog();
          ctx.render();
          ctx.notify("Personal cover saved.");
        } else await deletePhoto(owner, id);
      })
      .catch((error) =>
        showError(
          error instanceof Error ? error.message : "Could not save this photo.",
        ),
      )
      .finally(() => {
        button.disabled = false;
      });
  };
  d.querySelector("#remove-cover")?.addEventListener("click", () => {
    if (
      ctx.updateTrip((t) => {
        delete t.coverPhoto;
      })
    ) {
      closeDialog();
      ctx.render();
      ctx.notify("Destination cover restored.");
    }
  });
}
