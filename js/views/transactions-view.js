/**
 * js/views/transactions-view.js
 * Handles Transaction CRUD form, debounced live Naive Bayes auto-tagging,
 * debounced Transaction Filter Bar, filtered CSV export, bulk CSV import,
 * Clear All Transactions, and delegated edit/delete table actions.
 */

import { formatPHP, getTodayISO } from "../config.js";
import { getCurrentUser } from "../auth.js";
import { state, classifier, getMergedCategories, refreshScopes } from "../state.js";
import {
    createTransaction,
    updateTransaction,
    deleteTransaction,
    clearAllTransactions,
} from "../crud/transactions.js";
import { exportTransactionsToCSV, importTransactionsFromCSV } from "../crud/csv.js";
import { escapeHtml, showToast, debounce } from "../utils/dom.js";

function hasActiveFilters() {
    const f = state.filters;
    return Boolean(f.search || f.month !== "all" || f.type !== "all" || f.category !== "all" || f.dateFrom || f.dateTo);
}

function getFilteredTransactions() {
    const f = state.filters;
    const q = f.search.trim().toLowerCase();

    return state.transactions.filter((tx) => {
        if (f.month !== "all" && !String(tx.tx_date || "").startsWith(f.month)) return false;
        if (f.type !== "all" && tx.tx_type !== f.type) return false;
        if (f.category !== "all" && tx.category_name !== f.category) return false;
        if (f.dateFrom && tx.tx_date < f.dateFrom) return false;
        if (f.dateTo && tx.tx_date > f.dateTo) return false;
        if (q) {
            const hay = `${tx.description} ${tx.category_name} ${tx.tx_date}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
}

function cancelEditMode() {
    state.editingTxId = null;
    document.getElementById("tx-form").reset();
    document.getElementById("tx-date").value = getTodayISO();
    document.getElementById("tx-submit-btn").textContent = "Save Transaction";
    document.getElementById("tx-cancel-edit").classList.add("hidden");
}

export function renderTransactionsTable() {
    const tbody = document.getElementById("tx-table-body");
    const summaryEl = document.getElementById("tx-filter-summary");
    const filtered = getFilteredTransactions();

    const filteredNet = filtered.reduce(
        (sum, tx) => sum + (tx.tx_type === "income" ? Number(tx.amount_php) : -Number(tx.amount_php)),
        0
    );
    summaryEl.textContent = `Showing ${filtered.length} of ${state.transactions.length} transactions • Net: ${formatPHP(filteredNet)}`;

    if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-hint">${
            state.transactions.length ? "No transactions match your active filters." : "No transactions recorded yet."
        }</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered
        .map((tx) => {
            const conf = tx.ml_confidence ? `${Math.round(Number(tx.ml_confidence) * 100)}%` : "—";
            return `
                <tr>
                    <td>${tx.tx_date}</td>
                    <td>${escapeHtml(tx.description)}</td>
                    <td><span class="cat-pill">${escapeHtml(tx.category_name)}</span></td>
                    <td><span class="ml-pill">${conf}</span></td>
                    <td class="tx-amt ${tx.tx_type}">${tx.tx_type === "income" ? "+" : "-"}${formatPHP(tx.amount_php)}</td>
                    <td class="action-cell">
                        <button class="icon-mini edit" data-edit-tx="${tx.transaction_id}" title="Edit">✎</button>
                        <button class="icon-mini del" data-del-tx="${tx.transaction_id}" title="Delete">✕</button>
                    </td>
                </tr>`;
        })
        .join("");
}

export function initTransactionsView() {
    const txDescInput = document.getElementById("tx-desc");
    const txCatSelect = document.getElementById("tx-category");
    const txTypeSelect = document.getElementById("tx-type");
    const mlBadge = document.getElementById("ml-suggestion-badge");

    document.getElementById("tx-date").value = getTodayISO();

    // Debounced live Naive Bayes prediction
    const handleLiveMLPredict = debounce(() => {
        const text = txDescInput.value.trim();
        if (text.length < 2) {
            mlBadge.innerHTML = `<span class="ml-dot"></span> Type a description for Naive Bayes auto-tag`;
            return;
        }
        const pred = classifier.predict(text);
        const pct = Math.round(pred.confidence * 100);
        mlBadge.innerHTML = `
            <span class="ml-dot active"></span>
            <strong>Naive Bayes Suggestion:</strong> ${escapeHtml(pred.category)} (${pct}% confidence)
            <button type="button" class="link-btn" data-apply-ml="${escapeHtml(pred.category)}">Apply</button>
        `;

        const { incomes } = getMergedCategories();
        if (!state.editingTxId && pred.matchedTokens > 0 && pred.confidence >= 0.45) {
            txCatSelect.value = pred.category;
            txTypeSelect.value = incomes.includes(pred.category) ? "income" : "expense";
        }
    }, 130);

    txDescInput.addEventListener("input", handleLiveMLPredict);

    // Delegated listener for "Apply" ML button
    mlBadge.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-apply-ml]");
        if (!btn) return;
        txCatSelect.value = btn.dataset.applyMl;
        showToast(`Applied ML category: ${btn.dataset.applyMl}`, "info");
    });

    // Create / Update transaction submit
    document.getElementById("tx-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const user = getCurrentUser();
        const payload = {
            description: txDescInput.value,
            amount_php: document.getElementById("tx-amount").value,
            tx_type: txTypeSelect.value,
            category_name: txCatSelect.value,
            tx_date: document.getElementById("tx-date").value || getTodayISO(),
        };

        try {
            if (state.editingTxId) {
                await updateTransaction(user.user_id, state.editingTxId, payload, classifier);
                showToast("Transaction updated & Naive Bayes retrained.", "success");
                cancelEditMode();
            } else {
                await createTransaction(user.user_id, payload, classifier);
                showToast("Transaction logged in PHP!", "success");
                e.target.reset();
                document.getElementById("tx-date").value = getTodayISO();
                mlBadge.innerHTML = `<span class="ml-dot"></span> Type a description for Naive Bayes auto-tag`;
            }
            await refreshScopes(["transactions"]);
        } catch (err) {
            showToast(err.message || "Could not save transaction.", "error");
        }
    });

    document.getElementById("tx-cancel-edit").addEventListener("click", cancelEditMode);

    // Delegated click handler for Edit & Delete buttons inside #tx-table-body
    document.getElementById("tx-table-body").addEventListener("click", async (e) => {
        const editBtn = e.target.closest("[data-edit-tx]");
        if (editBtn) {
            const tx = state.transactions.find((t) => t.transaction_id === editBtn.dataset.editTx);
            if (!tx) return;
            state.editingTxId = tx.transaction_id;
            txDescInput.value = tx.description;
            document.getElementById("tx-amount").value = tx.amount_php;
            txTypeSelect.value = tx.tx_type;
            txCatSelect.value = tx.category_name;
            document.getElementById("tx-date").value = tx.tx_date;
            document.getElementById("tx-submit-btn").textContent = "Update Transaction";
            document.getElementById("tx-cancel-edit").classList.remove("hidden");
            txDescInput.focus();
            return;
        }

        const delBtn = e.target.closest("[data-del-tx]");
        if (delBtn) {
            try {
                await deleteTransaction(getCurrentUser().user_id, delBtn.dataset.delTx);
                showToast("Transaction deleted.", "info");
                await refreshScopes(["transactions"]);
            } catch (err) {
                showToast(err.message || "Delete failed.", "error");
            }
        }
    });

    // Transaction Filter Bar (debounced search + instant dropdown/date filters)
    const syncFilters = () => {
        state.filters.search = document.getElementById("tx-filter-search").value;
        state.filters.month = document.getElementById("tx-filter-month").value;
        state.filters.type = document.getElementById("tx-filter-type").value;
        state.filters.category = document.getElementById("tx-filter-category").value;
        state.filters.dateFrom = document.getElementById("tx-filter-from").value;
        state.filters.dateTo = document.getElementById("tx-filter-to").value;
        renderTransactionsTable();
    };
    document.getElementById("tx-filter-search").addEventListener("input", debounce(syncFilters, 140));
    ["tx-filter-month", "tx-filter-type", "tx-filter-category", "tx-filter-from", "tx-filter-to"].forEach((id) => {
        document.getElementById(id).addEventListener("change", syncFilters);
    });

    document.getElementById("btn-reset-filters").addEventListener("click", () => {
        document.getElementById("tx-filter-search").value = "";
        document.getElementById("tx-filter-month").value = "all";
        document.getElementById("tx-filter-type").value = "all";
        document.getElementById("tx-filter-category").value = "all";
        document.getElementById("tx-filter-from").value = "";
        document.getElementById("tx-filter-to").value = "";
        syncFilters();
        showToast("Transaction filters reset.", "info");
    });

    // Clear All Transactions (protected by per-user SQL DELETE RLS policy)
    document.getElementById("btn-clear-tx").addEventListener("click", async () => {
        const user = getCurrentUser();
        if (!state.transactions.length) {
            return showToast("Your transaction ledger is already empty.", "info");
        }
        const ok = confirm(
            "Clear ALL your Pennywise transactions?\n\nThis executes a per-user SQL DELETE restricted to your account only and cannot be undone."
        );
        if (!ok) return;

        try {
            await clearAllTransactions(user.user_id);
            showToast("All transactions cleared safely.", "info");
            await refreshScopes(["transactions"]);
        } catch (err) {
            showToast(err.message || "Clear failed.", "error");
        }
    });

    // Filtered CSV Export & Bulk CSV Import
    document.getElementById("btn-export-csv").addEventListener("click", () => {
        const rowsToExport = getFilteredTransactions();
        if (!rowsToExport.length) {
            return showToast("No matching transactions to export.", "info");
        }
        const filtered = hasActiveFilters();
        exportTransactionsToCSV(rowsToExport, filtered ? "-filtered" : "");
        showToast(
            filtered
                ? `Exported ${rowsToExport.length} filtered transaction(s) to CSV.`
                : `Exported all ${rowsToExport.length} transactions to CSV.`,
            "success"
        );
    });

    const csvInput = document.getElementById("csv-file-input");
    document.getElementById("btn-import-csv").addEventListener("click", () => csvInput.click());
    csvInput.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const count = await importTransactionsFromCSV(getCurrentUser().user_id, text, classifier);
            showToast(`Bulk imported & auto-tagged ${count} transactions from CSV!`, "success");
            await refreshScopes(["transactions"]);
        } catch (err) {
            showToast(err.message || "CSV import error.", "error");
        } finally {
            csvInput.value = "";
        }
    });
}
