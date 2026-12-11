/**
 * js/database.js
 * Database abstraction layer supporting:
 *   1. Live Supabase Auth + PostgreSQL (with RLS, Per-User DELETE & Admin SELECT policies)
 *   2. Automatic Local Demo Mode (localStorage) when Supabase keys are not yet configured
 */

import { SUPABASE_CONFIG, isSupabaseConfigured, getCurrentMonthKey, getTodayISO, shiftMonthKey } from "./config.js";

let supabaseClient = null;
let activeMode = "demo"; // "supabase" | "demo"

const DEMO_STORAGE_KEY = "pennywise_demo_db_v3_1";

export function initDatabase() {
    if (isSupabaseConfigured() && window.supabase && typeof window.supabase.createClient === "function") {
        supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
        activeMode = "supabase";
    } else {
        supabaseClient = null;
        activeMode = "demo";
    }
    return { mode: activeMode, client: supabaseClient };
}

export function getDatabaseMode() {
    return activeMode;
}

export function setDatabaseMode(mode) {
    if (mode === "supabase" && supabaseClient) {
        activeMode = "supabase";
    } else {
        activeMode = "demo";
    }
}

export function getSupabaseClient() {
    return supabaseClient;
}

/* ============================================================================
 * LOCAL DEMO STORAGE HELPERS
 * ============================================================================ */
function generateId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Math.random().toString(36).slice(2, 11) + "-" + Date.now();
}

function getDateOffset(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
}

function buildSeedDemoData(userId, fullName, email, role) {
    const month = getCurrentMonthKey();
    return {
        users_profile: [
            {
                user_id: userId,
                full_name: fullName,
                email,
                role,
                currency_code: "PHP",
                created_at: new Date().toISOString(),
            },
            {
                user_id: "pilot-faculty-01",
                full_name: "Faculty Evaluator (Pilot)",
                email: "faculty.pilot@sti-caloocan.edu.ph",
                role: "Parent",
                currency_code: "PHP",
                created_at: new Date().toISOString(),
            },
            {
                user_id: "pilot-student-02",
                full_name: "BSCS Student Evaluator (Pilot)",
                email: "student.pilot@sti-caloocan.edu.ph",
                role: "Student",
                currency_code: "PHP",
                created_at: new Date().toISOString(),
            },
        ],
        categories: [
            {
                category_id: generateId(),
                user_id: userId,
                name: "Pet Care",
                type: "expense",
                icon_key: "paw",
                created_at: new Date().toISOString(),
            },
            {
                category_id: generateId(),
                user_id: userId,
                name: "Printing Side Hustle",
                type: "income",
                icon_key: "printer",
                created_at: new Date().toISOString(),
            },
        ],
        transactions: [
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Income / Allowance",
                amount_php: 4500.0,
                description: "Weekly Allowance & Printing Side Income",
                tx_type: "income",
                tx_date: getDateOffset(6),
                ml_predicted_cat: "Income / Allowance",
                ml_confidence: 0.96,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Food & Dining",
                amount_php: 145.0,
                description: "Jollibee C1 Lunch Meal",
                tx_type: "expense",
                tx_date: getDateOffset(1),
                ml_predicted_cat: "Food & Dining",
                ml_confidence: 0.94,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Food & Dining",
                amount_php: 1475.0,
                description: "Karinderya Meals & Weekly Groceries",
                tx_type: "expense",
                tx_date: getDateOffset(4),
                ml_predicted_cat: "Food & Dining",
                ml_confidence: 0.91,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Transport",
                amount_php: 26.0,
                description: "Jeepney Fare to STI Caloocan",
                tx_type: "expense",
                tx_date: getDateOffset(0),
                ml_predicted_cat: "Transport",
                ml_confidence: 0.95,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Transport",
                amount_php: 454.0,
                description: "LRT Beep Card Reload & Tricycle",
                tx_type: "expense",
                tx_date: getDateOffset(3),
                ml_predicted_cat: "Transport",
                ml_confidence: 0.89,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "School & Supplies",
                amount_php: 650.0,
                description: "Bond Paper Ream & Project Binding",
                tx_type: "expense",
                tx_date: getDateOffset(2),
                ml_predicted_cat: "School & Supplies",
                ml_confidence: 0.88,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Utilities",
                amount_php: 800.0,
                description: "Meralco & Fiber Internet Share",
                tx_type: "expense",
                tx_date: getDateOffset(5),
                ml_predicted_cat: "Utilities",
                ml_confidence: 0.97,
                is_user_corrected: false,
            },
            // Previous Month (M-1) sample history
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Income / Allowance",
                amount_php: 6000.0,
                description: "Monthly Allowance & Printing Orders",
                tx_type: "income",
                tx_date: `${shiftMonthKey(month, -1)}-05`,
                ml_predicted_cat: "Income / Allowance",
                ml_confidence: 0.95,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Food & Dining",
                amount_php: 1850.0,
                description: "BonChon Bibimbowl & Campus Lunches",
                tx_type: "expense",
                tx_date: `${shiftMonthKey(month, -1)}-12`,
                ml_predicted_cat: "Food & Dining",
                ml_confidence: 0.93,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Transport",
                amount_php: 740.0,
                description: "Jeepney & LRT Monthly Commute",
                tx_type: "expense",
                tx_date: `${shiftMonthKey(month, -1)}-18`,
                ml_predicted_cat: "Transport",
                ml_confidence: 0.94,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Utilities",
                amount_php: 950.0,
                description: "Meralco Electric & Wi-Fi Share",
                tx_type: "expense",
                tx_date: `${shiftMonthKey(month, -1)}-22`,
                ml_predicted_cat: "Utilities",
                ml_confidence: 0.96,
                is_user_corrected: false,
            },
            // Two Months Ago (M-2) sample history
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Income / Allowance",
                amount_php: 5500.0,
                description: "Allowance & Document Printing Service",
                tx_type: "income",
                tx_date: `${shiftMonthKey(month, -2)}-04`,
                ml_predicted_cat: "Income / Allowance",
                ml_confidence: 0.95,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "Food & Dining",
                amount_php: 1620.0,
                description: "Karinderya Meals & Groceries",
                tx_type: "expense",
                tx_date: `${shiftMonthKey(month, -2)}-14`,
                ml_predicted_cat: "Food & Dining",
                ml_confidence: 0.91,
                is_user_corrected: false,
            },
            {
                transaction_id: generateId(),
                user_id: userId,
                category_name: "School & Supplies",
                amount_php: 1100.0,
                description: "STI Exam Permit & Project Printing",
                tx_type: "expense",
                tx_date: `${shiftMonthKey(month, -2)}-20`,
                ml_predicted_cat: "School & Supplies",
                ml_confidence: 0.90,
                is_user_corrected: false,
            },
        ],
        budgets: [
            {
                budget_id: generateId(),
                user_id: userId,
                category_name: "Food & Dining",
                monthly_limit_php: 2000.0,
                alert_threshold_pct: 80,
                period_month: month,
            },
            {
                budget_id: generateId(),
                user_id: userId,
                category_name: "Transport",
                monthly_limit_php: 1000.0,
                alert_threshold_pct: 80,
                period_month: month,
            },
            {
                budget_id: generateId(),
                user_id: userId,
                category_name: "School & Supplies",
                monthly_limit_php: 1500.0,
                alert_threshold_pct: 80,
                period_month: month,
            },
            {
                budget_id: generateId(),
                user_id: userId,
                category_name: "Utilities",
                monthly_limit_php: 1200.0,
                alert_threshold_pct: 80,
                period_month: month,
            },
        ],
        savings_goals: [
            {
                goal_id: generateId(),
                user_id: userId,
                goal_name: "Emergency Reserve",
                target_amount_php: 10000.0,
                current_amount_php: 7500.0,
                target_date: "2027-03-30",
            },
            {
                goal_id: generateId(),
                user_id: userId,
                goal_name: "PC Upgrade / Tuition Fund",
                target_amount_php: 15000.0,
                current_amount_php: 6000.0,
                target_date: "2027-08-15",
            },
        ],
        recurring_transactions: [
            {
                recurring_id: generateId(),
                user_id: userId,
                description: "Weekly Student Allowance",
                category_name: "Income / Allowance",
                amount_php: 1500.0,
                tx_type: "income",
                frequency: "weekly",
                next_run_date: getTodayISO(),
                is_active: true,
            },
            {
                recurring_id: generateId(),
                user_id: userId,
                description: "Monthly Fiber Internet Share",
                category_name: "Utilities",
                amount_php: 500.0,
                tx_type: "expense",
                frequency: "monthly",
                next_run_date: getTodayISO(),
                is_active: true,
            },
        ],
        ml_training_samples: [],
        user_feedback: [
            {
                feedback_id: generateId(),
                user_id: userId,
                rating: 5,
                comments: "Auto-tagging Jollibee and Jeepney fares saves so much time!",
                submitted_at: getDateOffset(1) + "T09:15:00.000Z",
            },
            {
                feedback_id: generateId(),
                user_id: "pilot-faculty-01",
                rating: 5,
                comments: "Clean dark mode and instant PHP budget threshold alerts between classes.",
                submitted_at: getDateOffset(2) + "T14:30:00.000Z",
            },
            {
                feedback_id: generateId(),
                user_id: "pilot-student-02",
                rating: 4,
                comments: "CSV export and custom categories make tracking allowances really easy.",
                submitted_at: getDateOffset(3) + "T18:10:00.000Z",
            },
        ],
    };
}

function readDemoDB(userId, fullName = "Demo User", email = "demo@pennywise.local", role = "Student") {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
        const seeded = buildSeedDemoData(userId, fullName, email, role);
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
    }
    return JSON.parse(raw);
}

function writeDemoDB(db) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

export function resetDemoDB(userId, fullName, email, role) {
    const seeded = buildSeedDemoData(userId, fullName, email, role);
    writeDemoDB(seeded);
    return seeded;
}

/* ============================================================================
 * UNIFIED CRUD WRAPPERS (PostgreSQL RLS + Local Demo Fallback)
 * ============================================================================ */

export async function dbSelect(table, userId, orderCol = null, ascending = false) {
    if (activeMode === "supabase" && supabaseClient) {
        let query = supabaseClient.from(table).select("*").eq("user_id", userId);
        if (orderCol) {
            query = query.order(orderCol, { ascending });
        }
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }

    const db = readDemoDB(userId);
    const rows = (db[table] || []).filter((r) => r.user_id === userId);
    if (orderCol) {
        rows.sort((a, b) => {
            const av = a[orderCol] ?? "";
            const bv = b[orderCol] ?? "";
            if (av < bv) return ascending ? -1 : 1;
            if (av > bv) return ascending ? 1 : -1;
            return 0;
        });
    }
    return rows;
}

/**
 * Admin Cross-User SELECT Wrapper:
 * Queries all rows in `table` without filtering by user_id.
 * In live Supabase mode, PostgreSQL RLS (`public.is_admin()`) enforces that ONLY
 * authenticated Admin users can read other users' feedback/profile rows.
 */
export async function dbSelectAllForAdmin(table, fallbackUserId, orderCol = null, ascending = false) {
    if (activeMode === "supabase" && supabaseClient) {
        let query = supabaseClient.from(table).select("*");
        if (orderCol) {
            query = query.order(orderCol, { ascending });
        }
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    }

    const db = readDemoDB(fallbackUserId);
    const rows = [...(db[table] || [])];
    if (orderCol) {
        rows.sort((a, b) => {
            const av = a[orderCol] ?? "";
            const bv = b[orderCol] ?? "";
            if (av < bv) return ascending ? -1 : 1;
            if (av > bv) return ascending ? 1 : -1;
            return 0;
        });
    }
    return rows;
}

export async function dbInsert(table, record) {
    if (activeMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.from(table).insert(record).select().single();
        if (error) throw error;
        return data;
    }

    const db = readDemoDB(record.user_id);
    const pkMap = {
        users_profile: "user_id",
        categories: "category_id",
        transactions: "transaction_id",
        budgets: "budget_id",
        savings_goals: "goal_id",
        recurring_transactions: "recurring_id",
        ml_training_samples: "sample_id",
        user_feedback: "feedback_id",
    };
    const pk = pkMap[table] || "id";
    const row = {
        ...record,
        [pk]: record[pk] || generateId(),
        created_at: record.created_at || new Date().toISOString(),
    };
    db[table] = db[table] || [];
    db[table].push(row);
    writeDemoDB(db);
    return row;
}

/**
 * Bulk Insert Wrapper (v3.0 Optimization):
 * Inserts an array of rows in a single PostgreSQL request instead of N sequential calls.
 */
export async function dbInsertMany(table, records) {
    if (!Array.isArray(records) || records.length === 0) return [];

    if (activeMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.from(table).insert(records).select();
        if (error) throw error;
        return data || [];
    }

    const db = readDemoDB(records[0].user_id);
    const pkMap = {
        users_profile: "user_id",
        categories: "category_id",
        transactions: "transaction_id",
        budgets: "budget_id",
        savings_goals: "goal_id",
        recurring_transactions: "recurring_id",
        ml_training_samples: "sample_id",
        user_feedback: "feedback_id",
    };
    const pk = pkMap[table] || "id";
    db[table] = db[table] || [];
    const nowIso = new Date().toISOString();
    const rows = records.map((rec) => ({
        ...rec,
        [pk]: rec[pk] || generateId(),
        created_at: rec.created_at || nowIso,
    }));
    db[table].push(...rows);
    writeDemoDB(db);
    return rows;
}

export async function dbUpdate(table, pkCol, pkVal, userId, updates) {
    if (activeMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient
            .from(table)
            .update(updates)
            .eq(pkCol, pkVal)
            .eq("user_id", userId)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    const db = readDemoDB(userId);
    db[table] = db[table] || [];
    const idx = db[table].findIndex((r) => r[pkCol] === pkVal && r.user_id === userId);
    if (idx === -1) throw new Error("Record not found.");
    db[table][idx] = { ...db[table][idx], ...updates };
    writeDemoDB(db);
    return db[table][idx];
}

export async function dbDelete(table, pkCol, pkVal, userId) {
    if (activeMode === "supabase" && supabaseClient) {
        const { error } = await supabaseClient
            .from(table)
            .delete()
            .eq(pkCol, pkVal)
            .eq("user_id", userId);
        if (error) throw error;
        return true;
    }

    const db = readDemoDB(userId);
    db[table] = (db[table] || []).filter((r) => !(r[pkCol] === pkVal && r.user_id === userId));
    writeDemoDB(db);
    return true;
}

export async function dbClearUserTable(table, userId) {
    if (activeMode === "supabase" && supabaseClient) {
        const { error } = await supabaseClient.from(table).delete().eq("user_id", userId);
        if (error) throw error;
        return true;
    }

    const db = readDemoDB(userId);
    db[table] = (db[table] || []).filter((r) => r.user_id !== userId);
    writeDemoDB(db);
    return true;
}
