/**
 * js/views/history-view.js (NEW in v3.1)
 * Dedicated Monthly Transaction History & Archive screen:
 *   - 6-Month Income vs. Expense comparative chart
 *   - Clickable Month-by-Month summary table (Inflows, Outflows, Net, Savings Rate, Count)
 *   - Drill-down ledger & category breakdown for any selected previous month
 *   - 1-click Export Month CSV + Open Month on Dashboard
 */

import { formatPHP, formatMonthLabel } from "../config.js";
import { state, setSelectedMonth } from "../state.js";
import {
    computeMonthlyHistory,
    computeBudgetAnalytics,
    renderMonthlyTrendChart,
    renderCategoryBreakdown,
} from "../insights.js";
import { exportTransactionsToCSV } from "../crud/csv.js";
import { switchView } from "./nav.js";
import { escapeHtml, showToast } from "../utils/dom.js";

export function renderHistory() {
    const historyRows = computeMonthlyHistory(state.transactions);
    const tbody = document.getElementById("history-months-tbody");
    const detailHeading = document.getElementById("history-detail-heading");
    const detailTbody = document.getElementById("history-detail-tbody");
    const detailCatEl = document.getElementById("history-detail-cats");

    renderMonthlyTrendChart(document.getElementById("history-trend-chart"), historyRows);

    if (!historyRows.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-hint">No transaction history yet. Log or import PHP transactions to build monthly archives.</td></tr>`;
        detailHeading.textContent = "Month Breakdown";
        detailTbody.innerHTML = `<tr><td colspan="4" class="empty-hint">Select a month above once transactions exist.</td></tr>`;
        detailCatEl.innerHTML = `<p class="empty-hint">No category data available.</p>`;
        return;
    }

    // Ensure historySelectedMonth points to an existing month if possible
    const available = historyRows.map((h) => h.month);
    if (!available.includes(state.historySelectedMonth)) {
        state.historySelectedMonth = available[0];
    }

    tbody.innerHTML = historyRows
        .map((m) => {
            const isSelected = m.month === state.historySelectedMonth;
            return `
                <tr class="history-row ${isSelected ? "selected" : ""}" data-history-month="${m.month}">
                    <td><b>${escapeHtml(m.label)}</b></td>
                    <td>${m.count}</td>
                    <td class="tx-amt income">+${formatPHP(m.inflow)}</td>
                    <td class="tx-amt expense">-${formatPHP(m.outflow)}</td>
                    <td class="tx-amt ${m.net >= 0 ? "income" : "outflow-text"}">${m.net >= 0 ? "+" : ""}${formatPHP(m.net)}</td>
                    <td><span class="cat-pill">${m.savingsRate}%</span></td>
                </tr>`;
        })
        .join("");

    // Render drill-down for the selected history month
    const active = historyRows.find((h) => h.month === state.historySelectedMonth) || historyRows[0];
    detailHeading.textContent = `${active.label} — ${active.count} Transaction(s) | Net: ${formatPHP(active.net)}`;

    const { spendByCat } = computeBudgetAnalytics(state.transactions, state.budgets, active.month);
    renderCategoryBreakdown(detailCatEl, spendByCat, `No expenses logged in ${active.label}.`);

    detailTbody.innerHTML = active.transactions
        .map(
            (tx) => `
            <tr>
                <td>${tx.tx_date}</td>
                <td>${escapeHtml(tx.description)}</td>
                <td><span class="cat-pill">${escapeHtml(tx.category_name)}</span></td>
                <td class="tx-amt ${tx.tx_type}">${tx.tx_type === "income" ? "+" : "-"}${formatPHP(tx.amount_php)}</td>
            </tr>`
        )
        .join("");
}

export function initHistoryView() {
    // Delegated click on any month row in the Monthly Summary table
    document.getElementById("history-months-tbody").addEventListener("click", (e) => {
        const row = e.target.closest("[data-history-month]");
        if (!row) return;
        state.historySelectedMonth = row.dataset.historyMonth;
        renderHistory();
    });

    // Export just the selected archive month to CSV
    document.getElementById("btn-history-export-month").addEventListener("click", () => {
        const month = state.historySelectedMonth;
        const rows = state.transactions.filter((tx) => String(tx.tx_date || "").startsWith(month));
        if (!rows.length) {
            return showToast("No transactions in this month to export.", "info");
        }
        exportTransactionsToCSV(rows, `-${month}`);
        showToast(`Exported ${rows.length} transaction(s) for ${formatMonthLabel(month)}.`, "success");
    });

    // Jump straight to Dashboard viewing that past month
    document.getElementById("btn-history-open-dashboard").addEventListener("click", () => {
        setSelectedMonth(state.historySelectedMonth);
        switchView("dashboard");
        showToast(`Dashboard switched to ${formatMonthLabel(state.historySelectedMonth)}.`, "info");
    });
}
