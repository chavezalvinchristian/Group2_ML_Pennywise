/**
 * js/views/recurring-view.js
 * Manages recurring PHP allowances/bills, Pause/Resume toggles, and Log Now execution.
 */

import { formatPHP, getTodayISO } from "../config.js";
import { getCurrentUser } from "../auth.js";
import { state, classifier, refreshScopes } from "../state.js";
import {
    createRecurring,
    toggleRecurringActive,
    runRecurringNow,
    deleteRecurring,
} from "../crud/recurring.js";
import { escapeHtml, showToast } from "../utils/dom.js";

export function renderRecurring() {
    const list = document.getElementById("recurring-list");
    if (!state.recurring.length) {
        list.innerHTML = `<p class="empty-hint">No recurring schedules yet.</p>`;
        return;
    }

    list.innerHTML = state.recurring
        .map(
            (r) => `
            <div class="card rec-card ${r.is_active ? "" : "paused"}">
                <div>
                    <h4>${escapeHtml(r.description)}</h4>
                    <div class="tx-meta">${escapeHtml(r.category_name)} • ${r.frequency.toUpperCase()} • Next: ${r.next_run_date}</div>
                </div>
                <div class="rec-right">
                    <span class="tx-amt ${r.tx_type}">${r.tx_type === "income" ? "+" : "-"}${formatPHP(r.amount_php)}</span>
                    <button class="btn-primary sm" data-run-rec="${r.recurring_id}">Log Now</button>
                    <button class="btn-secondary sm" data-toggle-rec="${r.recurring_id}">${r.is_active ? "Pause" : "Resume"}</button>
                    <button class="icon-mini del" data-del-rec="${r.recurring_id}">✕</button>
                </div>
            </div>`
        )
        .join("");
}

export function initRecurringView() {
    document.getElementById("rec-date").value = getTodayISO();

    document.getElementById("rec-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await createRecurring(getCurrentUser().user_id, {
                description: document.getElementById("rec-desc").value,
                amount_php: document.getElementById("rec-amount").value,
                tx_type: document.getElementById("rec-type").value,
                category_name: document.getElementById("rec-category").value,
                frequency: document.getElementById("rec-frequency").value,
                next_run_date: document.getElementById("rec-date").value,
            });
            showToast("Recurring transaction scheduled!", "success");
            e.target.reset();
            document.getElementById("rec-date").value = getTodayISO();
            await refreshScopes(["recurring"]);
        } catch (err) {
            showToast(err.message || "Failed to add recurring item.", "error");
        }
    });

    document.getElementById("recurring-list").addEventListener("click", async (e) => {
        const runBtn = e.target.closest("[data-run-rec]");
        if (runBtn) {
            const rec = state.recurring.find((r) => r.recurring_id === runBtn.dataset.runRec);
            if (!rec) return;
            await runRecurringNow(getCurrentUser().user_id, rec, classifier);
            showToast(`Logged recurring entry: ${rec.description}`, "success");
            await refreshScopes(["recurring", "transactions"]);
            return;
        }

        const toggleBtn = e.target.closest("[data-toggle-rec]");
        if (toggleBtn) {
            const rec = state.recurring.find((r) => r.recurring_id === toggleBtn.dataset.toggleRec);
            if (!rec) return;
            await toggleRecurringActive(getCurrentUser().user_id, rec);
            await refreshScopes(["recurring"]);
            return;
        }

        const delBtn = e.target.closest("[data-del-rec]");
        if (delBtn) {
            await deleteRecurring(getCurrentUser().user_id, delBtn.dataset.delRec);
            showToast("Recurring item removed.", "info");
            await refreshScopes(["recurring"]);
        }
    });
}
