/**
 * js/config.js (v3.0)
 * Central configuration for Supabase connection, cached PHP currency formatter, and default categories.
 */

export const APP_VERSION = "3.2";

export const SUPABASE_CONFIG = {
    url: "YOUR_SUPABASE_PROJECT_URL",      // e.g. "https://abcdefghijkl.supabase.co"
    anonKey: "YOUR_SUPABASE_ANON_KEY",     // e.g. "eyJhbGciOiJIUzI1NiIsInR5cCI6..."
};

export function isSupabaseConfigured() {
    return (
        Boolean(SUPABASE_CONFIG.url) &&
        Boolean(SUPABASE_CONFIG.anonKey) &&
        !SUPABASE_CONFIG.url.includes("YOUR_SUPABASE") &&
        !SUPABASE_CONFIG.anonKey.includes("YOUR_SUPABASE")
    );
}

export const DEFAULT_EXPENSE_CATEGORIES = [
    "Food & Dining",
    "Transport",
    "Utilities",
    "School & Supplies",
    "Shopping",
    "Entertainment",
    "Health",
    "Other",
];

export const DEFAULT_INCOME_CATEGORIES = [
    "Income / Allowance",
    "Salary",
    "Freelance / Side Hustle",
    "Other Income",
];

export const ALL_CATEGORIES = [
    ...DEFAULT_EXPENSE_CATEGORIES,
    ...DEFAULT_INCOME_CATEGORIES,
];

// Cached once at module load instead of recreating Intl.NumberFormat on every cell render
const PHP_FORMATTER = new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

export function formatPHP(amount) {
    return PHP_FORMATTER.format(Number(amount) || 0);
}

export function getCurrentMonthKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

export function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
/**
 * Converts "YYYY-MM" into a readable label like "November 2026".
 */
export function formatMonthLabel(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return "All Months";
    const [y, m] = monthKey.split("-").map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
}

/**
 * Returns a short month label like "Nov 26" for compact history charts.
 */
export function formatMonthShort(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return "";
    const [y, m] = monthKey.split("-").map(Number);
    const d = new Date(y, m - 1, 1);
    return d.toLocaleDateString("en-PH", { month: "short", year: "2-digit" });
}

/**
 * Shifts a "YYYY-MM" string by deltaMonths (e.g. -1 for previous month, +1 for next).
 */
export function shiftMonthKey(monthKey, deltaMonths) {
    const [y, m] = (monthKey || getCurrentMonthKey()).split("-").map(Number);
    const d = new Date(y, m - 1 + deltaMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
