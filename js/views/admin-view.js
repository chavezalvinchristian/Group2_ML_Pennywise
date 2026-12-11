/**
 * js/views/admin-view.js
 * Renders Admin Audit KPIs (total pilot feedback, average usability rating,
 * visible registered profiles) and cross-user evaluation feedback list.
 */

import { state } from "../state.js";
import { escapeHtml } from "../utils/dom.js";

export function renderAdminPanel() {
    const fbList = document.getElementById("admin-feedback-list");
    const totalEl = document.getElementById("admin-kpi-feedback");
    const avgEl = document.getElementById("admin-kpi-rating");
    const usersEl = document.getElementById("admin-kpi-users");
    if (!fbList) return;

    const profileMap = {};
    for (const p of state.adminProfiles) {
        profileMap[p.user_id] = `${p.full_name} (${p.role})`;
    }

    totalEl.textContent = state.feedback.length;
    const avg =
        state.feedback.length > 0
            ? (state.feedback.reduce((s, f) => s + Number(f.rating || 0), 0) / state.feedback.length).toFixed(1)
            : "0.0";
    avgEl.textContent = `${avg} / 5.0`;
    usersEl.textContent = state.adminProfiles.length;

    if (!state.feedback.length) {
        fbList.innerHTML = `<p class="empty-hint">No user feedback entries submitted yet.</p>`;
        return;
    }

    fbList.innerHTML = state.feedback
        .map(
            (f) => `
            <div class="tx-mini-row">
                <div>
                    <div class="tx-desc">${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)} <span class="muted" style="margin-left:8px;">${escapeHtml(profileMap[f.user_id] || "Pilot User")}</span></div>
                    <div class="tx-meta">${escapeHtml(f.comments)}</div>
                </div>
                <span class="muted">${String(f.submitted_at || "").slice(0, 10)}</span>
            </div>`
        )
        .join("");
}
