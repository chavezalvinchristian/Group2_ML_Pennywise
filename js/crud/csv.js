/**
 * js/crud/csv.js
 * Portable CSV export (supports active transaction filters) and single-request
 * bulk CSV import with automatic Naive Bayes category tagging.
 */

import { getTodayISO } from "../config.js";
import { createTransactionsBatch } from "./transactions.js";

function escapeCSV(val) {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function exportTransactionsToCSV(transactions, suffix = "") {
    const headers = [
        "tx_date",
        "description",
        "category_name",
        "tx_type",
        "amount_php",
        "ml_predicted_cat",
        "ml_confidence",
    ];
    const lines = [headers.join(",")];

    for (const tx of transactions) {
        const row = [
            tx.tx_date,
            tx.description,
            tx.category_name,
            tx.tx_type,
            Number(tx.amount_php).toFixed(2),
            tx.ml_predicted_cat || "",
            tx.ml_confidence ?? "",
        ].map(escapeCSV);
        lines.push(row.join(","));
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pennywise-transactions${suffix}-${getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function parseCSVLine(line) {
    const result = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
        } else if (ch === '"') {
            inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
            result.push(cur.trim());
            cur = "";
        } else {
            cur += ch;
        }
    }
    result.push(cur.trim());
    return result;
}

export async function importTransactionsFromCSV(userId, csvText, classifier) {
    const rawLines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    if (rawLines.length < 2) {
        throw new Error("CSV must contain a header row and at least one transaction row.");
    }

    const headers = parseCSVLine(rawLines[0]).map((h) => h.toLowerCase());
    const idxDate = headers.findIndex((h) => h.includes("date"));
    const idxDesc = headers.findIndex((h) => h.includes("desc") || h.includes("merchant") || h.includes("item"));
    const idxAmt = headers.findIndex((h) => h.includes("amount") || h.includes("php"));
    const idxType = headers.findIndex((h) => h.includes("type"));
    const idxCat = headers.findIndex((h) => h.includes("cat"));

    if (idxDesc === -1 || idxAmt === -1) {
        throw new Error("CSV headers must include at least 'description' and 'amount' columns.");
    }

    const batchPayloads = [];
    for (let i = 1; i < rawLines.length; i++) {
        const cols = parseCSVLine(rawLines[i]);
        const desc = cols[idxDesc];
        const amt = parseFloat(String(cols[idxAmt] || "").replace(/[^\d.-]/g, ""));
        if (!desc || Number.isNaN(amt)) continue;

        const rawType = idxType !== -1 ? (cols[idxType] || "").toLowerCase() : "";
        const txType = rawType.startsWith("inc") ? "income" : "expense";
        const txDate = idxDate !== -1 && /^\d{4}-\d{2}-\d{2}$/.test(cols[idxDate]) ? cols[idxDate] : getTodayISO();
        const providedCat = idxCat !== -1 ? cols[idxCat] : "";

        batchPayloads.push({
            description: desc,
            amount_php: Math.abs(amt),
            tx_type: txType,
            category_name: providedCat || classifier.predict(desc).category,
            tx_date: txDate,
        });
    }

    const inserted = await createTransactionsBatch(userId, batchPayloads, classifier);
    return inserted.length;
}
