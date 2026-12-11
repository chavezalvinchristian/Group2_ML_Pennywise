/**
 * js/views/profile-view.js
 * Handles Profile Area updates, actor role switching, in-app Password Change,
 * User Evaluation Feedback submission, and Demo Data restoration.
 */

import { getDatabaseMode, resetDemoDB } from "../database.js";
import { getCurrentUser, updateUserProfile, updatePassword } from "../auth.js";
import { submitFeedback } from "../crud/feedback.js";
import { refreshAllData, refreshScopes } from "../state.js";
import { updateHeaderAndProfileUI } from "./nav.js";
import { showToast } from "../utils/dom.js";

export function initProfileView() {
    document.getElementById("profile-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            const updated = await updateUserProfile({
                fullName: document.getElementById("profile-fullname").value,
                role: document.getElementById("profile-role").value,
            });
            updateHeaderAndProfileUI(updated);
            showToast("Profile Area updated!", "success");
            await refreshScopes(["feedback"]);
        } catch (err) {
            showToast(err.message || "Profile update failed.", "error");
        }
    });

    document.getElementById("profile-password-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const pw1 = document.getElementById("profile-pw-new").value;
        const pw2 = document.getElementById("profile-pw-confirm").value;
        if (pw1 !== pw2) return showToast("New passwords do not match.", "error");
        try {
            const res = await updatePassword(pw1);
            showToast(res.message, res.demo ? "info" : "success");
            e.target.reset();
        } catch (err) {
            showToast(err.message || "Failed to update password.", "error");
        }
    });

    document.getElementById("feedback-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await submitFeedback(getCurrentUser().user_id, {
                rating: document.getElementById("fb-rating").value,
                comments: document.getElementById("fb-comments").value,
            });
            showToast("Thank you! Feedback recorded for evaluation.", "success");
            e.target.reset();
            await refreshScopes(["feedback"]);
        } catch (err) {
            showToast(err.message || "Could not submit feedback.", "error");
        }
    });

    document.getElementById("btn-reset-demo").addEventListener("click", async () => {
        if (getDatabaseMode() !== "demo") {
            return showToast("Reset Demo only applies in Local Demo Mode.", "info");
        }
        const u = getCurrentUser();
        resetDemoDB(u.user_id, u.full_name, u.email, u.role);
        showToast("Demo sample data restored!", "success");
        await refreshAllData();
    });
}
