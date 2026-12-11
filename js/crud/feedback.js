/**
 * js/crud/feedback.js
 * CRUD and read operations for User Evaluation Feedback, persisted ML training samples,
 * and Admin cross-user audit queries (enforced by PostgreSQL `public.is_admin()` RLS).
 */

import { dbSelect, dbSelectAllForAdmin, dbInsert } from "../database.js";

export async function fetchMLSamples(userId) {
    return await dbSelect("ml_training_samples", userId);
}

/**
 * Fetches user feedback. When isAdmin=true, reads cross-user feedback permitted by
 * the PostgreSQL RLS policy `Admins read all feedback`.
 */
export async function fetchFeedback(userId, isAdmin = false) {
    if (isAdmin) {
        return await dbSelectAllForAdmin("user_feedback", userId, "submitted_at", false);
    }
    return await dbSelect("user_feedback", userId, "submitted_at", false);
}

export async function fetchProfilesForAdmin(userId, isAdmin = false) {
    if (!isAdmin) return [];
    return await dbSelectAllForAdmin("users_profile", userId, "created_at", false);
}

export async function submitFeedback(userId, { rating, comments }) {
    return await dbInsert("user_feedback", {
        user_id: userId,
        rating: Number(rating),
        comments: comments.trim(),
        submitted_at: new Date().toISOString(),
    });
}
