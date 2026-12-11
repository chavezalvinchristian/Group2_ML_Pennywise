/**
 * js/views/auth-view.js
 * Manages Login, Sign-Up, Forgot Password email requests, Password Recovery completion,
 * and Local Demo Mode role launchers (Student / Parent / Admin).
 */

import { isSupabaseConfigured } from "../config.js";
import {
    restoreSession,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    startDemoSession,
} from "../auth.js";
import { showToast } from "../utils/dom.js";

export function showAuthScreen() {
    document.getElementById("auth-screen").classList.remove("hidden");
    document.getElementById("app-shell").classList.add("hidden");
}

export function showPasswordRecoveryPanel() {
    showAuthScreen();
    document.getElementById("auth-main-panel").classList.add("hidden");
    document.getElementById("forgot-panel").classList.add("hidden");
    document.getElementById("recovery-panel").classList.remove("hidden");
    showToast("Recovery link verified! Set your new password below.", "info");
}

export function initAuthView(onAuthenticated) {
    const connBadge = document.getElementById("auth-connection-status");
    if (isSupabaseConfigured()) {
        connBadge.textContent = "Supabase Connected (Live Auth & PostgreSQL)";
        connBadge.classList.add("connected");
    } else {
        connBadge.textContent = "Supabase keys not set in js/config.js — Local Demo Mode ready";
    }

    const tabLogin = document.getElementById("tab-login");
    const tabSignup = document.getElementById("tab-signup");
    const signupExtra = document.getElementById("signup-extra-fields");
    const authSubmitBtn = document.getElementById("auth-submit-btn");
    const mainPanel = document.getElementById("auth-main-panel");
    const forgotPanel = document.getElementById("forgot-panel");
    const recoveryPanel = document.getElementById("recovery-panel");
    let authMode = "login";

    tabLogin.addEventListener("click", () => {
        authMode = "login";
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        signupExtra.classList.add("hidden");
        authSubmitBtn.textContent = "Sign In with Supabase";
    });

    tabSignup.addEventListener("click", () => {
        authMode = "signup";
        tabSignup.classList.add("active");
        tabLogin.classList.remove("active");
        signupExtra.classList.remove("hidden");
        authSubmitBtn.textContent = "Create Pennywise Account";
    });

    document.getElementById("btn-open-forgot").addEventListener("click", () => {
        mainPanel.classList.add("hidden");
        recoveryPanel.classList.add("hidden");
        forgotPanel.classList.remove("hidden");
        const existingEmail = document.getElementById("auth-email").value.trim();
        if (existingEmail) document.getElementById("forgot-email").value = existingEmail;
    });

    document.getElementById("btn-back-to-login").addEventListener("click", () => {
        forgotPanel.classList.add("hidden");
        recoveryPanel.classList.add("hidden");
        mainPanel.classList.remove("hidden");
    });

    document.getElementById("forgot-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("forgot-email").value.trim();
        try {
            const res = await requestPasswordReset(email);
            showToast(res.message, res.demo ? "info" : "success");
            forgotPanel.classList.add("hidden");
            mainPanel.classList.remove("hidden");
        } catch (err) {
            showToast(err.message || "Could not send password reset email.", "error");
        }
    });

    document.getElementById("recovery-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const pw1 = document.getElementById("recovery-pw-new").value;
        const pw2 = document.getElementById("recovery-pw-confirm").value;
        if (pw1 !== pw2) return showToast("Passwords do not match.", "error");

        try {
            const res = await updatePassword(pw1);
            showToast(res.message, "success");
            e.target.reset();
            recoveryPanel.classList.add("hidden");
            mainPanel.classList.remove("hidden");
            const user = await restoreSession();
            if (user) await onAuthenticated();
        } catch (err) {
            showToast(err.message || "Password update failed.", "error");
        }
    });

    document.getElementById("auth-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("auth-email").value.trim();
        const password = document.getElementById("auth-password").value;
        const fullName = document.getElementById("auth-fullname").value.trim() || "Pennywise User";
        const role = document.getElementById("auth-role").value;

        try {
            if (authMode === "signup") {
                const res = await signUp({ fullName, email, password, role });
                if (res.needsConfirmation) {
                    showToast("Account created! Check your email to confirm, then sign in.", "info");
                    return;
                }
            } else {
                await signIn({ email, password });
            }
            showToast("Welcome to Pennywise!", "success");
            await onAuthenticated();
        } catch (err) {
            showToast(err.message || "Authentication failed.", "error");
        }
    });

    document.querySelectorAll("[data-demo-role]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const role = btn.dataset.demoRole;
            const defaultNames = {
                Student: "Alvin Christian Chavez",
                Parent: "Household Parent User",
                Admin: "Group 2 System Admin",
            };
            startDemoSession(role, defaultNames[role]);
            showToast(`Launched Demo Mode as ${role}`, "success");
            await onAuthenticated();
        });
    });
}
