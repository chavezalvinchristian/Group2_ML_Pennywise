/**
 * js/crud/budgets.js
 * CRUD operations for dynamic monthly PHP category budgets and overspending thresholds.
 */

import { dbSelect, dbInsert, dbUpdate, dbDelete } from "../database.js";
import { getCurrentMonthKey } from "../config.js";

export async function fetchBudgets(userId) {
    return await dbSelect("budgets", userId, "category_name", true);
}

export async function saveBudget(userId, { category_name, monthly_limit_php, alert_threshold_pct = 80, period_month }) {
    const month = period_month || getCurrentMonthKey();
    const existing = await fetchBudgets(userId);
    const match = existing.find((b) => b.category_name === category_name && b.period_month === month);

    if (match) {
        return await dbUpdate("budgets", "budget_id", match.budget_id, userId, {
            monthly_limit_php: Number(Number(monthly_limit_php).toFixed(2)),
            alert_threshold_pct: Number(alert_threshold_pct),
        });
    }
    return await dbInsert("budgets", {
        user_id: userId,
        category_name,
        monthly_limit_php: Number(Number(monthly_limit_php).toFixed(2)),
        alert_threshold_pct: Number(alert_threshold_pct),
        period_month: month,
    });
}

export async function deleteBudget(userId, budgetId) {
    return await dbDelete("budgets", "budget_id", budgetId, userId);
}
