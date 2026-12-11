import { formatMonthLabel } from "../config.js";

/**
 * js/utils/dom.js
 * Shared DOM helpers: XSS-safe HTML escaping, toast notifications, debounce utility,
 * and dynamic category dropdown syncing across all views.
 */

export function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3400);
}

/**
 * Delays firing frequent input callbacks (search filtering, live ML typing) until typing pauses.
 */
export function debounce(fn, delayMs = 140) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delayMs);
    };
}

export function populateCategorySelects({ expenses, all }) {
    const txCat = document.getElementById("tx-category");
    const budgetCat = document.getElementById("budget-category");
    const recCat = document.getElementById("rec-category");
    const filterCat = document.getElementById("tx-filter-category");

    const prevTx = txCat.value;
    const prevBud = budgetCat.value;
    const prevRec = recCat.value;
    const prevFilter = filterCat.value;

    txCat.innerHTML = all.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    budgetCat.innerHTML = expenses.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    recCat.innerHTML = all.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    filterCat.innerHTML =
        `<option value="all">All Categories</option>` +
        all.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");

    if (prevTx && all.includes(prevTx)) txCat.value = prevTx;
    if (prevBud && expenses.includes(prevBud)) budgetCat.value = prevBud;
    if (prevRec && all.includes(prevRec)) recCat.value = prevRec;
    if (prevFilter && (prevFilter === "all" || all.includes(prevFilter))) filterCat.value = prevFilter;
}
export function populateMonthSelects(monthKeys, selectedMonth, activeFilterMonth = "all") {
    const globalSel = document.getElementById("global-month-select");
    const filterSel = document.getElementById("tx-filter-month");

    if (globalSel) {
        globalSel.innerHTML = monthKeys
            .map((m) => `<option value="${m}">${escapeHtml(formatMonthLabel(m))}</option>`)
            .join("");
        if (monthKeys.includes(selectedMonth)) {
            globalSel.value = selectedMonth;
        }
    }

    if (filterSel) {
        filterSel.innerHTML =
            `<option value="all">All Months (History)</option>` +
            monthKeys
                .map((m) => `<option value="${m}">${escapeHtml(formatMonthLabel(m))}</option>`)
                .join("");
        filterSel.value = activeFilterMonth === "all" || monthKeys.includes(activeFilterMonth)
            ? activeFilterMonth
            : "all";
    }
}
