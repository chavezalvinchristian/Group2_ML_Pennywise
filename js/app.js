/**
 * js/app.js (v3.1 Entry Point)
 * Bootstraps Supabase/Demo database, month switcher hooks, modular screen views,
 * and session restoration.
 */

import { initDatabase } from "./database.js";
import { restoreSession, subscribeAuthEvents, getCurrentUser } from "./auth.js";
import { fetchMLSamples } from "./crud/feedback.js";
import { getAvailableMonths } from "./insights.js";
import {
    state,
    classifier,
    getMergedCategories,
    registerRenderHooks,
    refreshAllData,
} from "./state.js";
import { populateCategorySelects, populateMonthSelects } from "./utils/dom.js";

import { initAuthView, showAuthScreen, showPasswordRecoveryPanel } from "./views/auth-view.js";
import { initNavView, switchView, updateHeaderAndProfileUI } from "./views/nav.js";
import { renderDashboard } from "./views/dashboard-view.js";
import { initTransactionsView, renderTransactionsTable } from "./views/transactions-view.js";
import { initHistoryView, renderHistory } from "./views/history-view.js";
import { initBudgetsView, renderBudgets, renderCategories } from "./views/budgets-view.js";
import { initSuggestionsView, updateSuggestionBadges } from "./views/suggestions-view.js";
import { initGoalsView, renderGoals } from "./views/goals-view.js";
import { initRecurringView, renderRecurring } from "./views/recurring-view.js";
import { renderInsights } from "./views/insights-view.js";
import { initProfileView } from "./views/profile-view.js";
import { renderAdminPanel } from "./views/admin-view.js";

function syncMonthDropdowns() {
    const months = getAvailableMonths(state.transactions, state.budgets);
    if (!months.includes(state.selectedMonth)) {
        months.push(state.selectedMonth);
        months.sort((a, b) => (a < b ? 1 : -1));
    }
    populateMonthSelects(months, state.selectedMonth, state.filters.month);
}

async function enterApp() {
    const user = getCurrentUser();
    if (!user) return showAuthScreen();

    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");

    classifier.reset();
    const samples = await fetchMLSamples(user.user_id);
    classifier.hydrateUserSamples(samples);

    updateHeaderAndProfileUI(user);
    await refreshAllData();
    switchView("dashboard");
}

async function bootstrap() {
    initDatabase();

    registerRenderHooks({
        syncCategories: () => populateCategorySelects(getMergedCategories()),
        syncMonths: syncMonthDropdowns,
        syncSuggestions: updateSuggestionBadges,
        renderDashboard,
        renderTransactions: renderTransactionsTable,
        renderHistory,
        renderBudgets,
        renderCategories,
        renderGoals,
        renderRecurring,
        renderInsights,
        renderAdmin: renderAdminPanel,
    });

    populateCategorySelects(getMergedCategories());
    syncMonthDropdowns();

    initAuthView(enterApp);
    initNavView(showAuthScreen);
    initTransactionsView();
    initHistoryView();
    initBudgetsView();
    initSuggestionsView();
    initGoalsView();
    initRecurringView();
    initProfileView();

    subscribeAuthEvents(() => {
        showPasswordRecoveryPanel();
    });

    const user = await restoreSession();
    if (user) {
        await enterApp();
    } else {
        showAuthScreen();
    }
}

document.addEventListener("DOMContentLoaded", bootstrap);
