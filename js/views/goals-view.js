/**
 * js/views/goals-view.js
 * Renders Savings Goals, dynamic completion timelines, and quick PHP contributions
 * with delegated click handling and single-table scoped refreshes.
 */

import { formatPHP } from "../config.js";
import { getCurrentUser } from "../auth.js";
import { state, refreshScopes } from "../state.js";
import { createGoal, contributeToGoal, deleteGoal } from "../crud/goals.js";
import { computeSummaryMetrics, estimateGoalTimeline } from "../insights.js";
import { escapeHtml, showToast } from "../utils/dom.js";

export function renderGoals() {
    const metrics = computeSummaryMetrics(state.transactions);
    const list = document.getElementById("goals-list");

    if (!state.goals.length) {
        list.innerHTML = `<p class="empty-hint">No savings goals yet. Set your first PHP target!</p>`;
        return;
    }

    list.innerHTML = state.goals
        .map((g) => {
            const pct = Math.min(
                100,
                Math.round((Number(g.current_amount_php) / Math.max(Number(g.target_amount_php), 1)) * 100)
            );
            const est = estimateGoalTimeline(g, metrics.monthNet);
            return `
                <div class="card goal-card">
                    <div class="budget-card-top">
                        <div>
                            <h4>${escapeHtml(g.goal_name)}</h4>
                            <span class="tag-ok">${est}</span>
                        </div>
                        <button class="icon-mini del" data-del-goal="${g.goal_id}" title="Delete Goal">✕</button>
                    </div>
                    <div class="progress-meta">
                        <span>${formatPHP(g.current_amount_php)} saved</span>
                        <span>Target: ${formatPHP(g.target_amount_php)} (${pct}%)</span>
                    </div>
                    <div class="progress-track lg">
                        <div class="progress-fill safe" style="width: ${pct}%"></div>
                    </div>
                    <div class="goal-actions">
                        <button class="btn-secondary sm" data-add-goal="${g.goal_id}" data-amt="200">+ ₱200</button>
                        <button class="btn-secondary sm" data-add-goal="${g.goal_id}" data-amt="500">+ ₱500</button>
                        <button class="btn-secondary sm" data-add-goal="${g.goal_id}" data-amt="1000">+ ₱1,000</button>
                    </div>
                </div>`;
        })
        .join("");
}

export function initGoalsView() {
    document.getElementById("goal-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await createGoal(getCurrentUser().user_id, {
                goal_name: document.getElementById("goal-name").value,
                target_amount_php: document.getElementById("goal-target").value,
                current_amount_php: document.getElementById("goal-current").value || 0,
                target_date: document.getElementById("goal-date").value,
            });
            showToast("Savings goal created!", "success");
            e.target.reset();
            await refreshScopes(["goals"]);
        } catch (err) {
            showToast(err.message || "Failed to create goal.", "error");
        }
    });

    document.getElementById("goals-list").addEventListener("click", async (e) => {
        const addBtn = e.target.closest("[data-add-goal]");
        if (addBtn) {
            const goal = state.goals.find((g) => g.goal_id === addBtn.dataset.addGoal);
            if (!goal) return;
            await contributeToGoal(getCurrentUser().user_id, goal, Number(addBtn.dataset.amt));
            showToast(`Added ${formatPHP(addBtn.dataset.amt)} to ${goal.goal_name}!`, "success");
            await refreshScopes(["goals"]);
            return;
        }

        const delBtn = e.target.closest("[data-del-goal]");
        if (delBtn) {
            await deleteGoal(getCurrentUser().user_id, delBtn.dataset.delGoal);
            showToast("Savings goal deleted.", "info");
            await refreshScopes(["goals"]);
        }
    });
}
