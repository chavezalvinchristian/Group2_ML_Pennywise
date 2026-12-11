/**
 * js/views/suggestions-view.js (NEW in v3.2)
 * Dedicated controller for the "Review Suggestions" ML Budget Advisor modal:
 *   - Updates live suggestion badge counts on Budgets & Dashboard buttons
 *   - Renders increase / create / trim-reallocate cards with ML trend explanation & confidence %
 *   - Supports 1-click Apply Suggestion, Dismiss, and Apply All Recommended Adjustments
 */

import { formatPHP, formatMonthLabel } from "../config.js";
import { getCurrentUser } from "../auth.js";
import { state, refreshScopes } from "../state.js";
import { saveBudget } from "../crud/budgets.js";
import { generateBudgetSuggestions } from "../ml-budget-advisor.js";
import { escapeHtml, showToast } from "../utils/dom.js";

const dismissedIds = new Set();

function getActiveAnalysis() {
    const analysis = generateBudgetSuggestions(
        state.transactions,
        state.budgets,
        state.selectedMonth
    );
    const active = analysis.suggestions.filter((s) => !dismissedIds.has(`${state.selectedMonth}:${s.id}`));
    return { ...analysis, suggestions: active };
}

/**
 * Keeps the numeric badge on both "Review Suggestions" buttons synced with live ML findings.
 */
export function updateSuggestionBadges() {
    const { suggestions } = getActiveAnalysis();
    const count = suggestions.length;
    const increaseCount = suggestions.filter((s) => s.action === "increase").length;

    const badges = [
        document.getElementById("budget-suggestions-badge"),
        document.getElementById("dash-suggestions-badge"),
    ];
    for (const badge of badges) {
        if (!badge) continue;
        badge.textContent = String(count);
        badge.classList.toggle("hidden", count === 0);
        badge.classList.toggle("warn-badge", increaseCount > 0);
    }
}

export function renderSuggestionsModal() {
    const { suggestions, totalIncreaseNeeded, totalFreedByTrim, targetMonth } = getActiveAnalysis();
    const subtitle = document.getElementById("suggestions-modal-subtitle");
    const reallocBox = document.getElementById("suggestions-realloc-banner");
    const listEl = document.getElementById("suggestions-list");
    const applyAllBtn = document.getElementById("btn-apply-all-suggestions");

    subtitle.textContent = `Analyzing spending trends through ${formatMonthLabel(targetMonth)} using EWMA + Linear Regression.`;

    // Show smart reallocation summary if both increases and trims exist
    if (totalIncreaseNeeded > 0 && totalFreedByTrim > 0) {
        const covered = Math.min(totalIncreaseNeeded, totalFreedByTrim);
        reallocBox.classList.remove("hidden");
        reallocBox.innerHTML = `
            <strong>Smart Reallocation Opportunity:</strong>
            High-spend categories need <b>+${formatPHP(totalIncreaseNeeded)}</b>, while under-used budgets can free <b>${formatPHP(totalFreedByTrim)}</b>
            (covering <b>${formatPHP(covered)}</b> without reducing your savings goal!).
        `;
    } else {
        reallocBox.classList.add("hidden");
        reallocBox.innerHTML = "";
    }

    applyAllBtn.classList.toggle("hidden", suggestions.length === 0);

    if (!suggestions.length) {
        listEl.innerHTML = `
            <div class="suggestion-empty">
                <div class="suggestion-empty-icon">✓</div>
                <h4>All Budgets Look Well-Balanced!</h4>
                <p class="muted">No categories currently need a budget increase or reallocation for ${escapeHtml(formatMonthLabel(targetMonth))}.</p>
            </div>`;
        return;
    }

    const actionLabels = {
        increase: { label: "Increase Budget", cls: "badge-increase" },
        create: { label: "Create Budget Cap", cls: "badge-create" },
        decrease: { label: "Trim & Reallocate", cls: "badge-decrease" },
    };

    listEl.innerHTML = suggestions
        .map((s) => {
            const meta = actionLabels[s.action];
            const deltaText =
                s.action === "create"
                    ? `New Cap: ${formatPHP(s.suggestedLimit)}`
                    : `${s.delta >= 0 ? "+" : "-"}${formatPHP(Math.abs(s.delta))}`;
            const confPct = Math.round(s.confidence * 100);

            return `
                <div class="suggestion-card ${s.action}">
                    <div class="suggestion-top">
                        <div>
                            <h4>${escapeHtml(s.category)}</h4>
                            <span class="suggestion-badge ${meta.cls}">${meta.label}</span>
                            <span class="ml-pill" style="margin-left:6px;">ML Confidence: ${confPct}%</span>
                        </div>
                        <div class="suggestion-delta ${s.action}">${deltaText}</div>
                    </div>

                    <div class="suggestion-numbers">
                        <span>Current Limit: <b>${s.currentLimit > 0 ? formatPHP(s.currentLimit) : "None"}</b></span>
                        <span class="suggestion-arrow">→</span>
                        <span>Suggested: <b class="emerald-text">${formatPHP(s.suggestedLimit)}</b></span>
                    </div>

                    <p class="suggestion-reason">${escapeHtml(s.reason)}</p>

                    <div class="btn-row">
                        <button class="btn-primary sm" type="button"
                            data-apply-suggestion="${escapeHtml(s.category)}"
                            data-suggested-limit="${s.suggestedLimit}"
                            data-suggested-threshold="${s.thresholdPct}">
                            Apply ${formatPHP(s.suggestedLimit)}
                        </button>
                        <button class="btn-secondary sm" type="button" data-dismiss-suggestion="${escapeHtml(s.id)}">
                            Dismiss
                        </button>
                    </div>
                </div>`;
        })
        .join("");
}

export function openSuggestionsModal() {
    renderSuggestionsModal();
    const modal = document.getElementById("budget-suggestions-modal");
    modal.classList.remove("hidden");
}

export function closeSuggestionsModal() {
    document.getElementById("budget-suggestions-modal").classList.add("hidden");
}

export function initSuggestionsView() {
    const modal = document.getElementById("budget-suggestions-modal");

    // Open buttons (on Budgets screen and Dashboard)
    document.getElementById("btn-review-suggestions").addEventListener("click", openSuggestionsModal);
    document.getElementById("btn-dash-review-suggestions").addEventListener("click", openSuggestionsModal);

    // Close controls (X button, Close button, backdrop click, Escape key)
    document.getElementById("btn-close-suggestions").addEventListener("click", closeSuggestionsModal);
    document.getElementById("btn-done-suggestions").addEventListener("click", closeSuggestionsModal);
    modal.addEventListener("click", (e) => {
        if (e.target === modal) closeSuggestionsModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !modal.classList.contains("hidden")) {
            closeSuggestionsModal();
        }
    });

    // Reset dismissed suggestions button
    document.getElementById("btn-recheck-suggestions").addEventListener("click", () => {
        dismissedIds.clear();
        updateSuggestionBadges();
        renderSuggestionsModal();
        showToast("Re-analyzed all categories with latest transactions.", "info");
    });

    // Delegated Apply & Dismiss clicks inside suggestion cards
    document.getElementById("suggestions-list").addEventListener("click", async (e) => {
        const applyBtn = e.target.closest("[data-apply-suggestion]");
        if (applyBtn) {
            const category = applyBtn.dataset.applySuggestion;
            const limit = Number(applyBtn.dataset.suggestedLimit);
            const threshold = Number(applyBtn.dataset.suggestedThreshold) || 80;
            try {
                await saveBudget(getCurrentUser().user_id, {
                    category_name: category,
                    monthly_limit_php: limit,
                    alert_threshold_pct: threshold,
                    period_month: state.selectedMonth,
                });
                showToast(`Updated ${category} budget to ${formatPHP(limit)}!`, "success");
                await refreshScopes(["budgets"]);
                renderSuggestionsModal();
            } catch (err) {
                showToast(err.message || "Could not apply suggestion.", "error");
            }
            return;
        }

        const dismissBtn = e.target.closest("[data-dismiss-suggestion]");
        if (dismissBtn) {
            dismissedIds.add(`${state.selectedMonth}:${dismissBtn.dataset.dismissSuggestion}`);
            updateSuggestionBadges();
            renderSuggestionsModal();
            showToast("Suggestion dismissed for this month.", "info");
        }
    });

    // Apply All Recommended Suggestions in one click
    document.getElementById("btn-apply-all-suggestions").addEventListener("click", async () => {
        const { suggestions } = getActiveAnalysis();
        if (!suggestions.length) return;
        const userId = getCurrentUser().user_id;

        try {
            for (const s of suggestions) {
                await saveBudget(userId, {
                    category_name: s.category,
                    monthly_limit_php: s.suggestedLimit,
                    alert_threshold_pct: s.thresholdPct,
                    period_month: state.selectedMonth,
                });
            }
            showToast(`Applied ${suggestions.length} ML budget suggestion(s)!`, "success");
            await refreshScopes(["budgets"]);
            renderSuggestionsModal();
        } catch (err) {
            showToast(err.message || "Could not apply all suggestions.", "error");
        }
    });
}
