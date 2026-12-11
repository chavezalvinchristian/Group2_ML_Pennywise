/**
 * js/views/budgets-view.js (v3.1)
 * Renders Dynamic Monthly Budgets for `state.selectedMonth` + Custom Categories CRUD.
 */

import { formatPHP, formatMonthLabel } from "../config.js";
import { getCurrentUser } from "../auth.js";
import { state, refreshScopes } from "../state.js";
import { saveBudget, deleteBudget } from "../crud/budgets.js";
import { createCategory, updateCategory, deleteCategory } from "../crud/categories.js";
import { computeBudgetAnalytics } from "../insights.js";
import { escapeHtml, showToast } from "../utils/dom.js";

function cancelCategoryEditMode() {
    state.editingCatId = null;
    document.getElementById("cat-form").reset();
    document.getElementById("cat-submit-btn").textContent = "Add Custom Category";
    document.getElementById("cat-cancel-edit").classList.add("hidden");
}

export function renderBudgets() {
    const month = state.selectedMonth;
    const monthLabel = formatMonthLabel(month);
    const { budgets } = computeBudgetAnalytics(state.transactions, state.budgets, month);
    const list = document.getElementById("budgets-list");
    document.getElementById("budgets-form-heading").textContent = `Set Monthly Category Budget (${monthLabel})`;

    if (!budgets.length) {
        list.innerHTML = `<p class="empty-hint">No monthly budgets defined yet.</p>`;
        return;
    }

    list.innerHTML = budgets
        .map(
            (b) => `
            <div class="card budget-card">
                <div class="budget-card-top">
                    <div>
                        <h4>${escapeHtml(b.category_name)}</h4>
                        <span class="muted">Alert threshold: ${b.alert_threshold_pct}% • Viewing ${monthLabel}</span>
                    </div>
                    <button class="icon-mini del" data-del-budget="${b.budget_id}" title="Remove Budget">✕</button>
                </div>
                <div class="progress-meta">
                    <span>Spent: <b>${formatPHP(b.spent)}</b></span>
                    <span>Limit: <b>${formatPHP(b.monthly_limit_php)}</b> (${b.pct}%)</span>
                </div>
                <div class="progress-track lg">
                    <div class="progress-fill ${b.status}" style="width: ${Math.min(b.pct, 100)}%"></div>
                </div>
                <div class="budget-forecast">
                    ${
                        b.isCurrentMonth
                            ? `Forecasted month-end: <b>${formatPHP(b.projected)}</b>`
                            : `Final monthly actual: <b>${formatPHP(b.spent)}</b>`
                    }
                    ${
                        b.projectedOverrun > 0
                            ? `<span class="tag-warn">+${formatPHP(b.projectedOverrun)} ${b.isCurrentMonth ? "projected overrun" : "over limit"}</span>`
                            : `<span class="tag-ok">On Track</span>`
                    }
                </div>
            </div>`
        )
        .join("");
}

export function renderCategories() {
    const list = document.getElementById("custom-categories-list");
    if (!state.categories.length) {
        list.innerHTML = `<p class="empty-hint">No custom categories yet. Default PHP categories are active across all dropdowns.</p>`;
        return;
    }

    list.innerHTML = state.categories
        .map(
            (c) => `
            <div class="cat-chip-card">
                <div>
                    <span class="cat-pill">${escapeHtml(c.name)}</span>
                    <span class="muted" style="margin-left:8px;">${c.type.toUpperCase()} • icon: ${escapeHtml(c.icon_key || "tag")}</span>
                </div>
                <div class="btn-row">
                    <button class="icon-mini edit" data-edit-cat="${c.category_id}" title="Rename / Edit">✎</button>
                    <button class="icon-mini del" data-del-cat="${c.category_id}" title="Delete">✕</button>
                </div>
            </div>`
        )
        .join("");
}

export function initBudgetsView() {
    document.getElementById("budget-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await saveBudget(getCurrentUser().user_id, {
                category_name: document.getElementById("budget-category").value,
                monthly_limit_php: document.getElementById("budget-limit").value,
                alert_threshold_pct: document.getElementById("budget-threshold").value,
                period_month: state.selectedMonth,
            });
            showToast(`Budget saved for ${formatMonthLabel(state.selectedMonth)}!`, "success");
            e.target.reset();
            document.getElementById("budget-threshold").value = 80;
            await refreshScopes(["budgets"]);
        } catch (err) {
            showToast(err.message || "Failed to save budget.", "error");
        }
    });

    document.getElementById("budgets-list").addEventListener("click", async (e) => {
        const delBtn = e.target.closest("[data-del-budget]");
        if (!delBtn) return;
        try {
            await deleteBudget(getCurrentUser().user_id, delBtn.dataset.delBudget);
            showToast("Budget removed.", "info");
            await refreshScopes(["budgets"]);
        } catch (err) {
            showToast(err.message || "Could not remove budget.", "error");
        }
    });

    document.getElementById("cat-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const user = getCurrentUser();
        const payload = {
            name: document.getElementById("cat-name").value,
            type: document.getElementById("cat-type").value,
            icon_key: document.getElementById("cat-icon").value,
        };
        try {
            if (state.editingCatId) {
                await updateCategory(user.user_id, state.editingCatId, payload);
                showToast(`Updated custom category "${payload.name}"!`, "success");
                cancelCategoryEditMode();
            } else {
                await createCategory(user.user_id, payload);
                showToast(`Added custom category "${payload.name}"!`, "success");
                e.target.reset();
            }
            await refreshScopes(["categories"]);
        } catch (err) {
            showToast(err.message || "Could not save custom category.", "error");
        }
    });

    document.getElementById("cat-cancel-edit").addEventListener("click", cancelCategoryEditMode);

    document.getElementById("custom-categories-list").addEventListener("click", async (e) => {
        const editBtn = e.target.closest("[data-edit-cat]");
        if (editBtn) {
            const cat = state.categories.find((c) => c.category_id === editBtn.dataset.editCat);
            if (!cat) return;
            state.editingCatId = cat.category_id;
            document.getElementById("cat-name").value = cat.name;
            document.getElementById("cat-type").value = cat.type;
            document.getElementById("cat-icon").value = cat.icon_key || "tag";
            document.getElementById("cat-submit-btn").textContent = "Update Category";
            document.getElementById("cat-cancel-edit").classList.remove("hidden");
            document.getElementById("cat-name").focus();
            return;
        }

        const delBtn = e.target.closest("[data-del-cat]");
        if (delBtn) {
            try {
                await deleteCategory(getCurrentUser().user_id, delBtn.dataset.delCat);
                showToast("Custom category deleted.", "info");
                await refreshScopes(["categories"]);
            } catch (err) {
                showToast(err.message || "Could not delete category.", "error");
            }
        }
    });
}
