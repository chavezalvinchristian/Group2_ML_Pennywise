/**
 * js/state.js (v3.1)
 * Central application state, selectedMonth for browsing previous months,
 * shared Naive Bayes classifier instance, and targeted refreshScopes() optimization.
 */

import {
    DEFAULT_EXPENSE_CATEGORIES,
    DEFAULT_INCOME_CATEGORIES,
    getCurrentMonthKey,
} from "./config.js";
import { getCurrentUser } from "./auth.js";
import { NaiveBayesClassifier } from "./ml-classifier.js";
import { fetchCategories } from "./crud/categories.js";
import { fetchTransactions } from "./crud/transactions.js";
import { fetchBudgets } from "./crud/budgets.js";
import { fetchGoals } from "./crud/goals.js";
import { fetchRecurring } from "./crud/recurring.js";
import { fetchFeedback, fetchProfilesForAdmin } from "./crud/feedback.js";

export const classifier = new NaiveBayesClassifier();

export const state = {
    activeView: "dashboard",
    selectedMonth: getCurrentMonthKey(),
    historySelectedMonth: getCurrentMonthKey(),
    categories: [],
    transactions: [],
    budgets: [],
    goals: [],
    recurring: [],
    feedback: [],
    adminProfiles: [],
    editingTxId: null,
    editingCatId: null,
    filters: {
        search: "",
        month: "all",
        type: "all",
        category: "all",
        dateFrom: "",
        dateTo: "",
    },
};

export function getMergedCategories() {
    const customExpenses = state.categories.filter((c) => c.type === "expense").map((c) => c.name);
    const customIncomes = state.categories.filter((c) => c.type === "income").map((c) => c.name);

    const expenses = Array.from(new Set([...DEFAULT_EXPENSE_CATEGORIES, ...customExpenses]));
    const incomes = Array.from(new Set([...DEFAULT_INCOME_CATEGORIES, ...customIncomes]));
    const all = Array.from(new Set([...expenses, ...incomes]));
    return { expenses, incomes, all };
}

const ALL_SCOPES = ["categories", "transactions", "budgets", "goals", "recurring", "feedback"];
let renderHooks = {};

export function registerRenderHooks(hooks) {
    renderHooks = hooks;
}

/**
 * Switches the active month across Dashboard, Budgets, Insights, and History without extra DB queries.
 */
export function setSelectedMonth(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return;
    state.selectedMonth = monthKey;
    state.historySelectedMonth = monthKey;
    renderHooks.syncMonths?.();
    renderHooks.renderDashboard?.();
    renderHooks.renderBudgets?.();
    renderHooks.renderInsights?.();
    renderHooks.renderHistory?.();
    renderHooks.syncSuggestions?.();
}

export async function refreshScopes(scopes = ALL_SCOPES) {
    const user = getCurrentUser();
    if (!user) return;

    const scopeSet = new Set(scopes);
    const isAdmin = user.role === "Admin";
    const jobs = [];

    if (scopeSet.has("categories")) {
        jobs.push(fetchCategories(user.user_id).then((d) => { state.categories = d; }));
    }
    if (scopeSet.has("transactions")) {
        jobs.push(fetchTransactions(user.user_id).then((d) => { state.transactions = d; }));
    }
    if (scopeSet.has("budgets")) {
        jobs.push(fetchBudgets(user.user_id).then((d) => { state.budgets = d; }));
    }
    if (scopeSet.has("goals")) {
        jobs.push(fetchGoals(user.user_id).then((d) => { state.goals = d; }));
    }
    if (scopeSet.has("recurring")) {
        jobs.push(fetchRecurring(user.user_id).then((d) => { state.recurring = d; }));
    }
    if (scopeSet.has("feedback")) {
        jobs.push(fetchFeedback(user.user_id, isAdmin).then((d) => { state.feedback = d; }));
        jobs.push(fetchProfilesForAdmin(user.user_id, isAdmin).then((d) => { state.adminProfiles = d; }));
    }

    await Promise.all(jobs);

    if (scopeSet.has("categories")) {
        renderHooks.syncCategories?.();
        renderHooks.renderCategories?.();
    }
    if (scopeSet.has("transactions") || scopeSet.has("budgets")) {
        renderHooks.syncMonths?.();
        renderHooks.renderDashboard?.();
        renderHooks.renderBudgets?.();
        renderHooks.renderInsights?.();
        renderHooks.renderHistory?.();
        renderHooks.syncSuggestions?.();
    }
    if (scopeSet.has("transactions")) {
        renderHooks.renderTransactions?.();
        renderHooks.renderGoals?.();
    }
    if (scopeSet.has("goals")) {
        renderHooks.renderGoals?.();
    }
    if (scopeSet.has("recurring")) {
        renderHooks.renderRecurring?.();
    }
    if (scopeSet.has("feedback")) {
        renderHooks.renderAdmin?.();
    }
}

export async function refreshAllData() {
    return await refreshScopes(ALL_SCOPES);
}
