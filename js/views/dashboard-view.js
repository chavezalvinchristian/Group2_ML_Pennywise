/**
 * js/views/dashboard-view.js (v3.1)
 * Renders Dashboard KPIs, Predictive Budget Alert banners, mini budget bars,
 * 7-day spending chart, and ledger activity scoped to `state.selectedMonth`.
 */

import { formatPHP, formatMonthLabel } from "../config.js";
import { state } from "../state.js";
import {
    computeSummaryMetrics,
    computeBudgetAnalytics,
    computeLast7DaysSpend,
    renderWeeklySpendChart,
} from "../insights.js";
import { escapeHtml } from "../utils/dom.js";

export function renderDashboard() {
    const month = state.selectedMonth;
    const monthLabel = formatMonthLabel(month);
    const metrics = computeSummaryMetrics(state.transactions, month);
    const { budgets, alerts } = computeBudgetAnalytics(state.transactions, state.budgets, month);

    document.getElementById("kpi-balance").textContent = formatPHP(metrics.netBalance);
    document.getElementById("kpi-inflow").textContent = `+${formatPHP(metrics.monthIn)}`;
    document.getElementById("kpi-outflow").textContent = `-${formatPHP(metrics.monthOut)}`;
    document.getElementById("kpi-savings-rate").textContent = `${metrics.savingsRate}%`;

    document.getElementById("kpi-inflow-label").textContent = `${monthLabel} Inflows`;
    document.getElementById("kpi-outflow-label").textContent = `${monthLabel} Outflows`;
    document.getElementById("dash-budgets-heading").textContent = `Dynamic Budgets (${monthLabel})`;
    document.getElementById("dash-recent-heading").textContent = `Ledger Activity (${monthLabel})`;

    const alertBox = document.getElementById("dashboard-alerts");
    if (alerts.length > 0) {
        alertBox.classList.remove("hidden");
        alertBox.innerHTML = alerts
            .map(
                (a) => `
                <div class="alert-banner ${a.status}">
                    <strong>${a.isCurrentMonth ? "Predictive Budget Alert" : "Monthly Budget Alert"} — ${escapeHtml(a.category)}:</strong>
                    Reached <b>${a.pct}%</b> (${formatPHP(a.spent)} / ${formatPHP(a.limit)}).
                    ${
                        a.isCurrentMonth && a.projectedOverrun > 0
                            ? `Projected <b>+${formatPHP(a.projectedOverrun)}</b> over limit by month-end.`
                            : a.pct >= 100
                              ? `Exceeded limit by <b>${formatPHP(a.spent - a.limit)}</b> in ${monthLabel}.`
                              : "Monitor spending closely."
                    }
                </div>`
            )
            .join("");
    } else {
        alertBox.classList.add("hidden");
        alertBox.innerHTML = "";
    }

    const dashBudgets = document.getElementById("dash-budgets-list");
    if (!budgets.length) {
        dashBudgets.innerHTML = `<p class="empty-hint">No budgets set yet. Visit Budgets to add monthly PHP limits.</p>`;
    } else {
        dashBudgets.innerHTML = budgets
            .slice(0, 4)
            .map(
                (b) => `
                <div class="progress-row">
                    <div class="progress-meta">
                        <span>${escapeHtml(b.category_name)}</span>
                        <span>${formatPHP(b.spent)} / ${formatPHP(b.monthly_limit_php)} (${b.pct}%)</span>
                    </div>
                    <div class="progress-track">
                        <div class="progress-fill ${b.status}" style="width: ${Math.min(b.pct, 100)}%"></div>
                    </div>
                </div>`
            )
            .join("");
    }

    const weekly = computeLast7DaysSpend(state.transactions);
    renderWeeklySpendChart(document.getElementById("dash-weekly-chart"), weekly);

    const monthTxs = state.transactions.filter((tx) => String(tx.tx_date || "").startsWith(month));
    const dashRecent = document.getElementById("dash-recent-list");
    if (!monthTxs.length) {
        dashRecent.innerHTML = `<p class="empty-hint">No transactions recorded in ${monthLabel}. Switch months above or add an entry.</p>`;
    } else {
        dashRecent.innerHTML = monthTxs
            .slice(0, 6)
            .map(
                (tx) => `
                <div class="tx-mini-row">
                    <div>
                        <div class="tx-desc">${escapeHtml(tx.description)}</div>
                        <div class="tx-meta">${escapeHtml(tx.category_name)} • ${tx.tx_date}</div>
                    </div>
                    <div class="tx-amt ${tx.tx_type}">
                        ${tx.tx_type === "income" ? "+" : "-"}${formatPHP(tx.amount_php)}
                    </div>
                </div>`
            )
            .join("");
    }
}
