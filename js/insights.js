/**
 * js/insights.js (v3.1)
 * Month-aware financial KPIs, dynamic budget utilization & overspending alerts,
 * monthly history rollups across all previous months, and green dark-mode charts.
 */

import { formatPHP, getCurrentMonthKey, formatMonthLabel, formatMonthShort } from "./config.js";

/**
 * Returns sorted list of all available YYYY-MM month keys (newest first),
 * always including the current month.
 */
export function getAvailableMonths(transactions = [], budgets = []) {
    const months = new Set([getCurrentMonthKey()]);
    for (const tx of transactions) {
        const m = String(tx.tx_date || "").slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
    }
    for (const b of budgets) {
        if (/^\d{4}-\d{2}$/.test(b.period_month || "")) months.add(b.period_month);
    }
    return Array.from(months).sort((a, b) => (a < b ? 1 : -1));
}

/**
 * Computes all-time net balance plus inflows, outflows, net savings, and savings rate
 * for the selected month (`targetMonth`, defaults to current month).
 */
export function computeSummaryMetrics(transactions, targetMonth = getCurrentMonthKey()) {
    let totalIn = 0;
    let totalOut = 0;
    let monthIn = 0;
    let monthOut = 0;

    for (const tx of transactions) {
        const amt = Number(tx.amount_php) || 0;
        const inTargetMonth = String(tx.tx_date || "").startsWith(targetMonth);
        if (tx.tx_type === "income") {
            totalIn += amt;
            if (inTargetMonth) monthIn += amt;
        } else {
            totalOut += amt;
            if (inTargetMonth) monthOut += amt;
        }
    }

    const netBalance = totalIn - totalOut;
    const monthNet = monthIn - monthOut;
    const savingsRate = monthIn > 0 ? Math.max(0, Math.round((monthNet / monthIn) * 100)) : 0;

    return { totalIn, totalOut, netBalance, monthIn, monthOut, monthNet, savingsRate, month: targetMonth };
}

/**
 * Evaluates category spend for `targetMonth` against monthly budget limits.
 * Uses month-end forecasting for the current month and exact actuals for past months.
 */
export function computeBudgetAnalytics(transactions, budgets, targetMonth = getCurrentMonthKey()) {
    const currentMonth = getCurrentMonthKey();
    const isCurrentMonth = targetMonth === currentMonth;

    const now = new Date();
    const dayOfMonth = Math.max(now.getDate(), 1);
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

    const spendByCat = {};
    for (const tx of transactions) {
        if (tx.tx_type === "expense" && String(tx.tx_date || "").startsWith(targetMonth)) {
            spendByCat[tx.category_name] = (spendByCat[tx.category_name] || 0) + (Number(tx.amount_php) || 0);
        }
    }

    // Prefer budgets configured for targetMonth; fallback to latest budget per category so past months stay comparable
    const exactMonthBudgets = budgets.filter((b) => b.period_month === targetMonth);
    let activeBudgets = exactMonthBudgets;
    if (activeBudgets.length === 0 && budgets.length > 0) {
        const byCat = new Map();
        for (const b of budgets) {
            if (!byCat.has(b.category_name)) byCat.set(b.category_name, b);
        }
        activeBudgets = Array.from(byCat.values());
    }

    const alerts = [];
    const enriched = activeBudgets.map((b) => {
        const spent = spendByCat[b.category_name] || 0;
        const limit = Number(b.monthly_limit_php) || 1;
        const pct = Math.round((spent / limit) * 100);
        const threshold = Number(b.alert_threshold_pct) || 80;
        const projected = isCurrentMonth
            ? Number(((spent / dayOfMonth) * daysInMonth).toFixed(2))
            : Number(spent.toFixed(2));
        const projectedOverrun = Math.max(0, Number((projected - limit).toFixed(2)));

        let status = "safe";
        if (pct >= 100) status = "danger";
        else if (pct >= threshold) status = "warning";

        if (status !== "safe") {
            alerts.push({
                category: b.category_name,
                pct,
                spent,
                limit,
                projectedOverrun,
                status,
                isCurrentMonth,
            });
        }

        return { ...b, spent, pct, status, projected, projectedOverrun, isCurrentMonth };
    });

    return { budgets: enriched, alerts, spendByCat, isCurrentMonth };
}

/**
 * Groups all transactions by YYYY-MM (newest first) for the Monthly History view.
 */
export function computeMonthlyHistory(transactions) {
    const map = {};

    for (const tx of transactions) {
        const month = String(tx.tx_date || "").slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(month)) continue;
        if (!map[month]) {
            map[month] = {
                month,
                label: formatMonthLabel(month),
                shortLabel: formatMonthShort(month),
                inflow: 0,
                outflow: 0,
                count: 0,
                transactions: [],
            };
        }
        const amt = Number(tx.amount_php) || 0;
        if (tx.tx_type === "income") map[month].inflow += amt;
        else map[month].outflow += amt;
        map[month].count += 1;
        map[month].transactions.push(tx);
    }

    return Object.values(map)
        .map((m) => {
            const net = m.inflow - m.outflow;
            const savingsRate = m.inflow > 0 ? Math.max(0, Math.round((net / m.inflow) * 100)) : 0;
            return { ...m, net, savingsRate };
        })
        .sort((a, b) => (a.month < b.month ? 1 : -1));
}

export function estimateGoalTimeline(goal, monthlyNetSavings) {
    const remaining = Math.max(0, Number(goal.target_amount_php) - Number(goal.current_amount_php));
    if (remaining === 0) return "Goal Reached!";

    if (monthlyNetSavings <= 0) {
        return goal.target_date ? `Target: ${goal.target_date}` : "Increase monthly savings";
    }
    const monthsNeeded = Math.ceil(remaining / monthlyNetSavings);
    const estDate = new Date();
    estDate.setMonth(estDate.getMonth() + monthsNeeded);
    return `Est: ${estDate.toLocaleDateString("en-PH", { month: "short", year: "numeric" })}`;
}

export function computeLast7DaysSpend(transactions) {
    const days = [];
    const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const map = {};

    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        const item = { iso, label: dayLabels[d.getDay()], amount: 0 };
        days.push(item);
        map[iso] = item;
    }

    for (const tx of transactions) {
        if (tx.tx_type === "expense" && map[tx.tx_date]) {
            map[tx.tx_date].amount += Number(tx.amount_php) || 0;
        }
    }
    return days;
}

export function renderWeeklySpendChart(containerEl, series) {
    if (!containerEl) return;
    const maxVal = Math.max(...series.map((d) => d.amount), 100);

    containerEl.innerHTML = series
        .map((d) => {
            const pct = Math.max(6, Math.round((d.amount / maxVal) * 100));
            return `
                <div class="bar-col" title="${d.iso}: ${formatPHP(d.amount)}">
                    <span class="bar-value">${d.amount > 0 ? "₱" + Math.round(d.amount) : ""}</span>
                    <div class="bar-track">
                        <div class="bar-fill" style="height: ${pct}%"></div>
                    </div>
                    <span class="bar-label">${d.label}</span>
                </div>
            `;
        })
        .join("");
}

/**
 * Renders a 6-month comparative Income vs. Expense bar chart for History & Insights.
 */
export function renderMonthlyTrendChart(containerEl, historyRows) {
    if (!containerEl) return;
    const recent = [...historyRows].slice(0, 6).reverse();

    if (!recent.length) {
        containerEl.innerHTML = `<p class="empty-hint">No multi-month history recorded yet.</p>`;
        return;
    }

    const maxVal = Math.max(...recent.flatMap((m) => [m.inflow, m.outflow]), 100);

    containerEl.innerHTML = recent
        .map((m) => {
            const inPct = Math.max(5, Math.round((m.inflow / maxVal) * 100));
            const outPct = Math.max(5, Math.round((m.outflow / maxVal) * 100));
            return `
                <div class="month-bar-group" title="${m.label} — In: ${formatPHP(m.inflow)} | Out: ${formatPHP(m.outflow)}">
                    <div class="dual-bars">
                        <div class="bar-track sm-track">
                            <div class="bar-fill income-bar" style="height: ${inPct}%"></div>
                        </div>
                        <div class="bar-track sm-track">
                            <div class="bar-fill expense-bar" style="height: ${outPct}%"></div>
                        </div>
                    </div>
                    <span class="bar-label">${m.shortLabel}</span>
                </div>
            `;
        })
        .join("");
}

export function renderCategoryBreakdown(containerEl, spendByCat, emptyLabel = "No expenses logged for this month yet.") {
    if (!containerEl) return;
    const entries = Object.entries(spendByCat).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, val]) => sum + val, 0);

    if (!entries.length || total === 0) {
        containerEl.innerHTML = `<p class="empty-hint">${emptyLabel}</p>`;
        return;
    }

    containerEl.innerHTML = entries
        .map(([cat, amt]) => {
            const pct = Math.round((amt / total) * 100);
            return `
                <div class="progress-row">
                    <div class="progress-meta">
                        <span>${cat}</span>
                        <span>${formatPHP(amt)} (${pct}%)</span>
                    </div>
                    <div class="progress-track">
                        <div class="progress-fill safe" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
        })
        .join("");
}
