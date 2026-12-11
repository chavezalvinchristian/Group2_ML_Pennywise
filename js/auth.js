/**
 * js/auth.js
 * Manages Supabase Authentication (Sign Up, Sign In, Sign Out, Session Restore,
 * Password Reset & Recovery), UML Actor Role selection (Student, Parent, Admin),
 * and Profile Area updates.
 */

import {
    getSupabaseClient,
    getDatabaseMode,
    setDatabaseMode,
    dbSelect,
    dbUpdate,
    dbInsert,
} from "./database.js";

const DEMO_SESSION_KEY = "pennywise_demo_session_v2";
let currentUser = null;

export function getCurrentUser() {
    return currentUser;
}

/**
 * Registers a callback when Supabase redirects the user back from a password recovery email.
 */
export function subscribeAuthEvents(onPasswordRecovery) {
    const sb = getSupabaseClient();
    if (!sb) return;

    sb.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY" && typeof onPasswordRecovery === "function") {
            onPasswordRecovery();
        }
    });
}

export async function restoreSession() {
    const sb = getSupabaseClient();
    if (sb && getDatabaseMode() === "supabase") {
        const { data, error } = await sb.auth.getSession();
        if (!error && data?.session?.user) {
            currentUser = await loadOrCreateProfile(data.session.user);
            return currentUser;
        }
    }

    const rawDemo = localStorage.getItem(DEMO_SESSION_KEY);
    if (rawDemo) {
        setDatabaseMode("demo");
        currentUser = JSON.parse(rawDemo);
        return currentUser;
    }
    return null;
}

async function loadOrCreateProfile(authUser) {
    const profiles = await dbSelect("users_profile", authUser.id);
    if (profiles.length > 0) {
        return profiles[0];
    }
    const fallbackProfile = {
        user_id: authUser.id,
        full_name: authUser.user_metadata?.full_name || authUser.email.split("@")[0],
        email: authUser.email,
        role: authUser.user_metadata?.role || "Student",
        currency_code: "PHP",
    };
    return await dbInsert("users_profile", fallbackProfile);
}

export async function signUp({ fullName, email, password, role = "Student" }) {
    const sb = getSupabaseClient();
    if (!sb) {
        throw new Error(
            "Supabase is not configured yet in js/config.js. Use Local Demo Mode or paste your Supabase URL & anon key."
        );
    }

    setDatabaseMode("supabase");
    const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
            data: { full_name: fullName, role },
        },
    });
    if (error) throw error;

    if (data?.session?.user) {
        currentUser = await loadOrCreateProfile(data.session.user);
        return { user: currentUser, needsConfirmation: false };
    }
    return { user: null, needsConfirmation: true };
}

export async function signIn({ email, password }) {
    const sb = getSupabaseClient();
    if (!sb) {
        throw new Error(
            "Supabase is not configured yet in js/config.js. Use Local Demo Mode or add your Supabase credentials."
        );
    }

    setDatabaseMode("supabase");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;

    currentUser = await loadOrCreateProfile(data.user);
    return currentUser;
}

/**
 * Sends a Supabase password recovery email redirecting back to this Pennywise URL.
 * Ensure your domain (or http://localhost:5500/**) is added in Supabase -> Auth -> URL Configuration.
 */
export async function requestPasswordReset(email) {
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail) throw new Error("Please enter your account email address.");

    const sb = getSupabaseClient();
    if (!sb) {
        return {
            demo: true,
            message:
                "Local Demo Mode: Connect Supabase in js/config.js to send real password recovery emails.",
        };
    }

    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) throw error;

    return {
        demo: false,
        message: `Password reset link sent to ${cleanEmail}. Check your inbox!`,
    };
}

/**
 * Completes password reset after the user clicks the email recovery link, or changes password in Profile Area.
 */
export async function updatePassword(newPassword) {
    if (!newPassword || newPassword.length < 6) {
        throw new Error("New password must be at least 6 characters.");
    }

    const sb = getSupabaseClient();
    if (!sb || getDatabaseMode() !== "supabase") {
        return {
            demo: true,
            message: "Password updated (simulated in Local Demo Mode).",
        };
    }

    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;

    return {
        demo: false,
        message: "Password updated securely in Supabase Auth!",
    };
}

export function startDemoSession(role = "Student", fullName = "Alvin Christian Chavez") {
    setDatabaseMode("demo");
    const demoUser = {
        user_id: "demo-user-sti-group2",
        full_name: fullName,
        email: `${role.toLowerCase()}@sti-caloocan.edu.ph`,
        role,
        currency_code: "PHP",
    };
    localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
    currentUser = demoUser;
    return currentUser;
}

export async function updateUserProfile({ fullName, role }) {
    if (!currentUser) throw new Error("No authenticated user.");
    const updates = { full_name: fullName.trim(), role };

    if (getDatabaseMode() === "supabase") {
        currentUser = await dbUpdate("users_profile", "user_id", currentUser.user_id, currentUser.user_id, updates);
    } else {
        currentUser = { ...currentUser, ...updates };
        localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(currentUser));
        try {
            await dbUpdate("users_profile", "user_id", currentUser.user_id, currentUser.user_id, updates);
        } catch {
            // Demo profile already synced via session
        }
    }
    return currentUser;
}

export async function signOut() {
    const sb = getSupabaseClient();
    if (sb && getDatabaseMode() === "supabase") {
        await sb.auth.signOut();
    }
    localStorage.removeItem(DEMO_SESSION_KEY);
    currentUser = null;
}
