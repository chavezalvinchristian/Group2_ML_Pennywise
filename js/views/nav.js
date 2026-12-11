/**
 * js/views/nav.js (v3.1)
 * Handles the expandable "P" -> "Pennywise" brand pill, circle-icon navigation,
 * global topbar Month Switcher (browse previous months), animated view switching,
 * topbar role/mode badges, and sign-out.
 */

import { shiftMonthKey } from "../config.js";
import { getDatabaseMode } from "../database.js";
import { signOut } from "../auth.js";
import { state, classifier, setSelectedMonth } from "../state.js";
import { showToast } from "../utils/dom.js";

const VIEW_TITLES = {
    dashboard: "Dashboard Overview",
    transactions: "Transactions, Filters & Naive Bayes Tagging",
    history: "Monthly Transaction History & Archive",
    budgets: "Dynamic Monthly Budgets & Custom Categories",
    goals: "Personal Savings Goals",
    recurring: "Recurring Schedules",
    insights: "Predictive Spending Insights",
    profile: "Profile Area, Security & Feedback",
    admin: "Admin System & Cross-User Feedback Audit",
};

export function switchView(viewName) {
    state.activeView = viewName;

    document.querySelectorAll(".circle-nav-btn[data-view]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    document.querySelectorAll(".view-panel").forEach((panel) => {
        panel.classList.toggle("active", panel.id === `view-${viewName}`);
    });

    document.getElementById("active-view-title").textContent = VIEW_TITLES[viewName] || "Pennywise";
}

export function updateHeaderAndProfileUI(user) {
    const initials = (user.full_name || "PW")
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("");

    document.getElementById("sidebar-avatar-initials").textContent = initials;
    document.getElementById("profile-avatar-large").textContent = initials;
    document.getElementById("header-greeting").textContent = `Welcome, ${user.full_name.split(" ")[0]}`;
    document.getElementById("header-role-pill").textContent = `${user.role} • PHP (₱)`;
    document.getElementById("header-mode-pill").textContent =
        getDatabaseMode() === "supabase" ? "Supabase RLS Active" : "Local Demo Mode";

    document.getElementById("profile-fullname").value = user.full_name;
    document.getElementById("profile-email").value = user.email;
    document.getElementById("profile-role").value = user.role;

    const adminBtn = document.getElementById("nav-admin-btn");
    adminBtn.classList.toggle("hidden", user.role !== "Admin");
}

export function initNavView(onSignedOut) {
    const brandPill = document.getElementById("brand-pill");
    brandPill.addEventListener("click", () => {
        brandPill.classList.toggle("expanded");
    });

    document.querySelectorAll(".circle-nav-btn[data-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
            switchView(btn.dataset.view);
        });
    });

    // Global Month Switcher controls in topbar
    const globalMonthSelect = document.getElementById("global-month-select");
    globalMonthSelect.addEventListener("change", () => {
        setSelectedMonth(globalMonthSelect.value);
    });

    document.getElementById("btn-month-prev").addEventListener("click", () => {
        setSelectedMonth(shiftMonthKey(state.selectedMonth, -1));
    });

    document.getElementById("btn-month-next").addEventListener("click", () => {
        setSelectedMonth(shiftMonthKey(state.selectedMonth, 1));
    });

    document.getElementById("btn-logout").addEventListener("click", async () => {
        await signOut();
        classifier.reset();
        showToast("Signed out cleanly.", "info");
        onSignedOut();
    });
}
