/**
 * WayFold: currency converter.
 *
 * Converts an amount with a reference rate on the budget tab. A newer conversion wins over an
 * older one, and a cancelled one never writes its result.
 */

import { fetchExchange } from "../services/api";
import { escapeHTML as e, money, timestamp } from "../ui/format";

/** The converter for one screen root, and a way to drop a conversion still in flight. */
export function createConverter(root: HTMLElement) {
  let conversionGeneration = 0;

  /** Converts an amount with the reference rate. A newer conversion wins over an older one. */
  async function convert(form: HTMLFormElement, data: FormData): Promise<void> {
    const generation = ++conversionGeneration;
    const result = root.querySelector<HTMLElement>("#convert-result")!;
    const button = form.querySelector<HTMLButtonElement>("button")!;
    button.disabled = true;
    result.textContent = "Checking reference rates…";
    const amount = Number(data.get("amount")),
      from = String(data.get("from")),
      to = String(data.get("to"));
    try {
      const rate = await fetchExchange(from, to);
      if (generation !== conversionGeneration || !result.isConnected) return;
      result.innerHTML = /* HTML */ `<strong
          >${e(money(amount, from))} =
          ${e(money(amount * rate.data.rate, to))}</strong
        ><small
          >Rate dated
          ${e(rate.data.date)}${rate.cached ? " · Saved " + e(timestamp(rate.fetchedAt)) : ""}</small
        >`;
    } catch {
      if (result.isConnected)
        result.textContent =
          "This rate is unavailable. Check your connection and try again.";
    } finally {
      button.disabled = false;
    }
  }

  return {
    convert,
    /** Ignores the result of any conversion still waiting for its rate. */
    cancel: () => {
      conversionGeneration++;
    },
  };
}
