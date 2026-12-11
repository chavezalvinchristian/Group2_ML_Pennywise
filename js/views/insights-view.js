/**
 * js/views/insights-view.js (v3.1)
 * Renders Naive Bayes model metrics, category spending breakdown for `state.selectedMonth`,
 * 6-month Income vs. Expense comparison chart, and 7-day trend.
 */

import { formatMonthLabel } from "../config.js";
import { state, classifier } from "../state.js";
import {
    computeBudgetAnalytics,
    computeMonthlyHistory,
    computeLast7DaysSpend,
    renderWeeklySpendChart,
    renderMonthlyTrendChart,
    renderCategoryBreakdown,
} from "../insights.js";

export function renderInsights() {
    const month = state.selectedMonth;
    const monthLabel = formatMonthLabel(month);
    const { spendByCat } = computeBudgetAnalytics(state.transactions, state.budgets, month);
    const historyRows = computeMonthlyHistory(state.transactions);
    const weekly = computeLast7DaysSpend(state.transactions);

    document.getElementById("insights-cat-heading").textContent = `Spend by Category (${monthLabel})`;

    renderCategoryBreakdown(
        document.getElementById("insights-category-bars"),
        spendByCat,
        `No expenses logged in ${monthLabel}.`
    );
    renderMonthlyTrendChart(document.getElementById("insights-monthly-chart"), historyRows);
    renderWeeklySpendChart(document.getElementById("insights-weekly-chart"), weekly);

    const stats = classifier.getStats();
    document.getElementById("ml-stat-docs").textContent = stats.totalDocuments;
    document.getElementById("ml-stat-vocab").textContent = stats.vocabularySize;
    document.getElementById("ml-stat-overrides").textContent = stats.userOverridesTrained;
}
