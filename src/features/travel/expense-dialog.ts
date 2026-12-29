/**
 * WayFold: expense dialog.
 *
 * Adds, edits, or removes a paid expense.
 */

import { expenseSchema, categoryLabels, categories } from "../../core/models";
import { openDialog, closeDialog, showError } from "../../ui/dialogs";
import { escapeHTML as e } from "../../ui/format";
import { currentTrip, type TravelContext } from "./context";

/** The add or edit expense dialog. */
export function openExpenseDialog(ctx: TravelContext, id?: string) {
  const t = currentTrip(ctx);
  if (!t) return;
  const old = t.expenses.find((x) => x.id === id);
  const d = openDialog(
    old ? "Edit paid expense" : "A little expense, accounted for.",
    "ACTUAL SPENDING",
    /* HTML */ `<form id="expense-form">
      <label
        >Expense<input
          name="title"
          maxlength="100"
          value="${e(old?.title ?? "")}"
          placeholder="Dinner, train tickets, hotel..."
          required
      /></label>
      <div class="form-columns">
        <label
          >Amount (${t.currency})<input
            name="amount"
            type="number"
            min="0"
            max="100000000"
            step="0.01"
            value="${old?.amount ?? 0}"
            required /></label
        ><label
          >Date<input
            name="date"
            type="date"
            min="${t.start}"
            max="${t.end}"
            value="${old?.date ?? ctx.state.day ?? t.start}"
            required
        /></label>
      </div>
      <label
        >Category<select name="category">
          ${categories.map((c) => /* HTML */ `<option value="${c}" ${c === (old?.category ?? "other") ? "selected" : ""}>${categoryLabels[c]}</option>`).join("")}
        </select></label
      ><label
        >Paid by (optional)<input
          name="paidBy"
          maxlength="60"
          value="${e(old?.paidBy ?? "")}"
          placeholder="A name for your records"
      /></label>
      <p id="form-error" class="form-error" role="alert" tabindex="-1"></p>
      <div class="dialog-footer">
        ${old ? '<button type="button" id="delete-expense" class="text-button text-danger">Remove expense</button>' : "<span>Amounts use the trip currency.</span>"}<button
          class="button primary"
          type="submit"
        >
          Save expense
        </button>
      </div>
    </form>`,
  );
  d.querySelector<HTMLFormElement>("#expense-form")!.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const parsed = expenseSchema.safeParse({
      id: old?.id ?? crypto.randomUUID(),
      title: data.get("title"),
      amount: Number(data.get("amount")),
      date: data.get("date"),
      category: data.get("category"),
      paidBy: data.get("paidBy"),
    });
    if (!parsed.success) {
      showError(parsed.error.issues[0]!.message);
      return;
    }
    if (
      ctx.updateTrip((t) => {
        t.expenses = old
          ? t.expenses.map((x) => (x.id === old.id ? parsed.data : x))
          : [...t.expenses, parsed.data];
      })
    ) {
      closeDialog();
      ctx.render();
      ctx.notify("Paid expense saved.");
    }
  };
  d.querySelector("#delete-expense")?.addEventListener("click", () => {
    if (
      ctx.updateTrip((t) => {
        t.expenses = t.expenses.filter((x) => x.id !== old?.id);
      })
    ) {
      closeDialog();
      ctx.render();
      ctx.notify("Expense removed.");
    }
  });
}
