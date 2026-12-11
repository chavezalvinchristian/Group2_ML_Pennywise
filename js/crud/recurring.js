/**
 * js/crud/recurring.js
 * CRUD operations for scheduled recurring income and expense entries.
 */

import { dbSelect, dbInsert, dbUpdate, dbDelete } from "../database.js";
import { getTodayISO } from "../config.js";
import { createTransaction } from "./transactions.js";

export async function fetchRecurring(userId) {
    return await dbSelect("recurring_transactions", userId, "next_run_date", true);
}

export async function createRecurring(userId, payload) {
    return await dbInsert("recurring_transactions", {
        user_id: userId,
        description: payload.description.trim(),
        category_name: payload.category_name,
        amount_php: Number(Number(payload.amount_php).toFixed(2)),
        tx_type: payload.tx_type,
        frequency: payload.frequency,
        next_run_date: payload.next_run_date || getTodayISO(),
        is_active: true,
    });
}

export async function toggleRecurringActive(userId, rec) {
    return await dbUpdate("recurring_transactions", "recurring_id", rec.recurring_id, userId, {
        is_active: !rec.is_active,
    });
}

export async function runRecurringNow(userId, rec, classifier) {
    await createTransaction(
        userId,
        {
            description: `${rec.description} (Recurring)`,
            amount_php: rec.amount_php,
            tx_type: rec.tx_type,
            category_name: rec.category_name,
            tx_date: getTodayISO(),
        },
        classifier
    );

    const nextDate = new Date(rec.next_run_date || getTodayISO());
    if (rec.frequency === "daily") nextDate.setDate(nextDate.getDate() + 1);
    else if (rec.frequency === "weekly") nextDate.setDate(nextDate.getDate() + 7);
    else nextDate.setMonth(nextDate.getMonth() + 1);

    return await dbUpdate("recurring_transactions", "recurring_id", rec.recurring_id, userId, {
        next_run_date: nextDate.toISOString().slice(0, 10),
    });
}

export async function deleteRecurring(userId, recurringId) {
    return await dbDelete("recurring_transactions", "recurring_id", recurringId, userId);
}
