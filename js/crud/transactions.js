/**
 * js/crud/transactions.js
 * CRUD operations for Philippine Peso (PHP) transactions, batch inserts for CSV,
 * Naive Bayes retraining hooks, and app-side Clear All (per-user SQL DELETE RLS).
 */

import { dbSelect, dbInsert, dbInsertMany, dbUpdate, dbDelete, dbClearUserTable } from "../database.js";
import { getTodayISO } from "../config.js";

export async function fetchTransactions(userId) {
    return await dbSelect("transactions", userId, "tx_date", false);
}

export async function createTransaction(userId, payload, classifier) {
    const mlPrediction = classifier.predict(payload.description);
    const chosenCategory = payload.category_name || mlPrediction.category;
    const isCorrected = Boolean(
        mlPrediction.matchedTokens > 0 && chosenCategory !== mlPrediction.category
    );

    const record = {
        user_id: userId,
        description: payload.description.trim(),
        amount_php: Number(Number(payload.amount_php).toFixed(2)),
        tx_type: payload.tx_type,
        category_name: chosenCategory,
        tx_date: payload.tx_date || getTodayISO(),
        ml_predicted_cat: mlPrediction.category,
        ml_confidence: mlPrediction.confidence,
        is_user_corrected: isCorrected,
    };

    const inserted = await dbInsert("transactions", record);

    if (isCorrected || mlPrediction.matchedTokens === 0) {
        classifier.train(record.description, chosenCategory, true);
        await dbInsert("ml_training_samples", {
            user_id: userId,
            token_text: record.description,
            assigned_category: chosenCategory,
        });
    }

    return inserted;
}

/**
 * Bulk creates transactions in 1 database call (used by CSV batch import).
 */
export async function createTransactionsBatch(userId, payloads, classifier) {
    if (!payloads.length) return [];

    const txRecords = [];
    const mlSamples = [];

    for (const payload of payloads) {
        const mlPrediction = classifier.predict(payload.description);
        const chosenCategory = payload.category_name || mlPrediction.category;
        const isCorrected = Boolean(
            mlPrediction.matchedTokens > 0 && chosenCategory !== mlPrediction.category
        );

        const cleanDesc = payload.description.trim();
        txRecords.push({
            user_id: userId,
            description: cleanDesc,
            amount_php: Number(Number(payload.amount_php).toFixed(2)),
            tx_type: payload.tx_type,
            category_name: chosenCategory,
            tx_date: payload.tx_date || getTodayISO(),
            ml_predicted_cat: mlPrediction.category,
            ml_confidence: mlPrediction.confidence,
            is_user_corrected: isCorrected,
        });

        if (isCorrected || mlPrediction.matchedTokens === 0) {
            classifier.train(cleanDesc, chosenCategory, true);
            mlSamples.push({
                user_id: userId,
                token_text: cleanDesc,
                assigned_category: chosenCategory,
            });
        }
    }

    const inserted = await dbInsertMany("transactions", txRecords);
    if (mlSamples.length > 0) {
        await dbInsertMany("ml_training_samples", mlSamples);
    }
    return inserted;
}

export async function updateTransaction(userId, transactionId, updates, classifier) {
    const cleanUpdates = {
        description: updates.description.trim(),
        amount_php: Number(Number(updates.amount_php).toFixed(2)),
        tx_type: updates.tx_type,
        category_name: updates.category_name,
        tx_date: updates.tx_date,
    };

    const updated = await dbUpdate("transactions", "transaction_id", transactionId, userId, cleanUpdates);

    if (classifier && cleanUpdates.description && cleanUpdates.category_name) {
        classifier.train(cleanUpdates.description, cleanUpdates.category_name, true);
        await dbInsert("ml_training_samples", {
            user_id: userId,
            token_text: cleanUpdates.description,
            assigned_category: cleanUpdates.category_name,
        });
    }
    return updated;
}

export async function deleteTransaction(userId, transactionId) {
    return await dbDelete("transactions", "transaction_id", transactionId, userId);
}

export async function clearAllTransactions(userId) {
    return await dbClearUserTable("transactions", userId);
}
