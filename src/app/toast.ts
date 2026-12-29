/**
 * WayFold: toast.
 *
 * The short message at the bottom of the screen, optionally with one action such as Undo.
 */

import { escapeHTML as e } from "../ui/format";
import { icon } from "../ui/icons";

/** A button on the toast and what it does. */
export interface ToastAction {
  label: string;
  run: () => void;
}

/** The toast in #toast: `notify` shows a message, `dismiss` hides it and drops its action. */
export function createToast() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: (() => void) | undefined;
  const box = () => document.querySelector<HTMLElement>("#toast");

  /** Shows a message for six seconds, or ten when it has an action. */
  function notify(message: string, action?: ToastAction): void {
    clearTimeout(timer);
    const toast = box()!;
    toast.innerHTML = /* HTML */ `<span>${e(message)}</span
      >${action ? /* HTML */ `<button id="toast-action">${e(action.label)}</button>` : ""}<button
        id="toast-dismiss"
        aria-label="Dismiss notification"
      >
        ${icon("x")}
      </button>`;
    toast.classList.add("visible");
    pending = action?.run;
    toast.querySelector("#toast-action")?.addEventListener("click", () => {
      pending?.();
      toast.classList.remove("visible");
    });
    toast
      .querySelector("#toast-dismiss")!
      .addEventListener("click", () => toast.classList.remove("visible"));
    timer = setTimeout(
      () => toast.classList.remove("visible"),
      action ? 10000 : 6000,
    );
  }

  /** Hides the toast now, so an Undo from the last session can no longer run. */
  function dismiss(): void {
    clearTimeout(timer);
    pending = undefined;
    box()?.classList.remove("visible");
  }

  return { notify, dismiss };
}
