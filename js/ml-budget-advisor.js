/**
 * js/ml-budget-advisor.js (NEW in v3.2)
 * Lightweight Client-Side Statistical ML Budget Advisor.
 *
 * Algorithm per expense category:
 *  1. Builds a chronological monthly spend time-series from historical PHP transactions.
 *  2. Computes an Exponentially Weighted Moving Average (EWMA, alpha = 0.55) to favor recent habits.
 *  3. Fits Ordinary Least Squares (OLS) Linear Regression (y = b0 + b1*x) when >= 2 months exist
 *     to detect upward/downward spending trends (slope b1).
 *  4. Blends historical forecast with a damped current-month run-rate (avoiding wild spikes on day 1-5)
 *     and adds a volatility-aware safety buffer (0.25 * stdDev), rounded cleanly to the nearest ₱50.
 *  5. Generates actionable suggestions:
 *       - "increase" : Predicted spend exceeds 90% of current limit (or already >=85% spent)
 *       - "create"   : Significant recurring/monthly spending (>= ₱300) with no budget limit set
 *       - "decrease" : Consistently under-utilized (< 55% of budget), freeing PHP for reallocation
 */

import { formatPHP, getCurrentMonthKey } from "./config.js";

function roundToNearest50(amount) {
    return Math.max(100, Math.ceil((Number(amount) || 0) / 50) * 50);
}

function computeOLSNext(values) {
    const n = values.length;
    if (n === 0) return { predicted: 0, slope: 0 };
    if (n === 1) return { predicted: values[0], slope: 0 };

    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;

    for (let i = 0; i < n; i++) {
        sumX += i;
        sumY += values[i];
        sumXY += i * values[i];
        sumXX += i * i;
    }

    const denom = n * sumXX - sumX * sumX;
    const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;
    const predicted = Math.max(0, intercept + slope * n);

    return { predicted, slope };
}

function computeEWMA(values, alpha = 0.55) {
    if (!values.length) return 0;
    let ewma = values[0];
    for (let i = 1; i < values.length; i++) {
        ewma = alpha * values[i] + (1 - alpha) * ewma;
    }
    return ewma;
}

function computeStdDev(values) {
    if (values.length < 2) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
    return Math.sqrt(variance);
}

/**
 * Generates ranked ML budget adjustment suggestions for the selected month.
 */
export function generateBudgetSuggestions(transactions = [], budgets = [], targetMonth = getCurrentMonthKey()) {
    const currentMonth = getCurrentMonthKey();
    const isCurrentMonth = targetMonth === currentMonth;

    const now = new Date();
    const dayOfMonth = Math.max(now.getDate(), 1);
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthProgress = isCurrentMonth ? Math.min(1, dayOfMonth / daysInMonth) : 1;

    // 1. Group expenses by category -> month -> PHP total
    const catMonthMap = {};
    const allMonthsSet = new Set();

    for (const tx of transactions) {
        if (tx.tx_type !== "expense") continue;
        const m = String(tx.tx_date || "").slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(m)) continue;
        if (m > targetMonth) continue; // ignore future-dated rows relative to targetMonth

        allMonthsSet.add(m);
        const cat = tx.category_name || "Other";
        catMonthMap[cat] = catMonthMap[cat] || {};
        catMonthMap[cat][m] = (catMonthMap[cat][m] || 0) + (Number(tx.amount_php) || 0);
    }

    const sortedMonths = Array.from(allMonthsSet).sort(); // oldest -> newest
    const historicalMonths = sortedMonths.filter((m) => m < targetMonth);

    // Build budget lookup for targetMonth (fallback to latest budget per category)
    const budgetByCat = new Map();
    for (const b of budgets) {
        if (b.period_month === targetMonth) {
            budgetByCat.set(b.category_name, b);
        }
    }
    for (const b of budgets) {
        if (!budgetByCat.has(b.category_name)) {
            budgetByCat.set(b.category_name, b);
        }
    }

    const allCats = new Set([...Object.keys(catMonthMap), ...budgetByCat.keys()]);
    const suggestions = [];

    for (const category of allCats) {
        const monthTotals = catMonthMap[category] || {};
        const currentSpend = Number((monthTotals[targetMonth] || 0).toFixed(2));

        // Chronological array of completed past months where this category had activity
        const pastSeries = historicalMonths
            .map((m) => monthTotals[m] || 0)
            .filter((val) => val > 0);

        const budgetObj = budgetByCat.get(category) || null;
        const currentLimit = budgetObj ? Number(budgetObj.monthly_limit_php) : 0;

        if (currentSpend === 0 && pastSeries.length === 0) continue;

        // Damped pace projection for current month (blends smooth linear pace with actual spend)
        let projectedTargetMonth = currentSpend;
        if (isCurrentMonth && currentSpend > 0) {
            const rawLinearPace = (currentSpend / dayOfMonth) * daysInMonth;
            // Dampen early-month spikes so day 2-10 doesn't over-extrapolate wildly
            const paceWeight = Math.min(0.85, 0.35 + monthProgress * 0.5);
            const baseline = pastSeries.length ? computeEWMA(pastSeries) : currentSpend * 1.25;
            projectedTargetMonth = Math.max(
                currentSpend,
                paceWeight * rawLinearPace + (1 - paceWeight) * baseline
            );
        }

        // Combine completed historical months with target month estimate for OLS + EWMA
        const fullSeries = [...pastSeries];
        if (projectedTargetMonth > 0) {
            fullSeries.push(projectedTargetMonth);
        }

        const ewma = computeEWMA(fullSeries, 0.55);
        const { predicted: olsPred, slope } = computeOLSNext(fullSeries);
        const stdDev = computeStdDev(fullSeries);

        // Weighted ML forecast: 50% EWMA + 30% OLS trend + 20% current-month projection
        const mlForecast =
            fullSeries.length >= 2
                ? 0.50 * ewma + 0.30 * olsPred + 0.20 * projectedTargetMonth
                : projectedTargetMonth;

        // Confidence score scales with months observed & spend consistency
        const monthsObserved = pastSeries.length + (currentSpend > 0 ? 1 : 0);
        const cv = mlForecast > 0 ? Math.min(1, stdDev / mlForecast) : 0.5;
        const confidence = Math.min(
            0.96,
            Math.max(0.58, Number((0.55 + Math.min(monthsObserved, 4) * 0.095 - cv * 0.12).toFixed(2)))
        );

        const safetyBuffer = Math.max(mlForecast * 0.10, stdDev * 0.25);
        const recommendedLimit = roundToNearest50(Math.max(mlForecast + safetyBuffer, currentSpend * 1.1));

        // CASE 1: Budget exists & spending is trending above or near limit -> SUGGEST INCREASE
        if (budgetObj) {
            const spendRatio = currentSpend / Math.max(currentLimit, 1);
            const forecastRatio = mlForecast / Math.max(currentLimit, 1);

            if ((forecastRatio >= 0.92 || spendRatio >= 0.85) && recommendedLimit >= currentLimit + 100) {
                const delta = recommendedLimit - currentLimit;
                const trendText =
                    slope > 40
                        ? `upward trend of +${formatPHP(slope)}/mo`
                        : `high utilization (${Math.round(spendRatio * 100)}% used)`;

                suggestions.push({
                    id: `inc-${category}`,
                    category,
                    action: "increase",
                    priority: 1,
                    currentLimit,
                    suggestedLimit: recommendedLimit,
                    delta,
                    currentSpend,
                    mlForecast: Number(mlForecast.toFixed(2)),
                    slope: Number(slope.toFixed(2)),
                    monthsObserved,
                    confidence,
                    thresholdPct: Number(budgetObj.alert_threshold_pct) || 80,
                    reason: `ML detected ${trendText} across ${monthsObserved} month(s), forecasting ${formatPHP(mlForecast)} vs. your ${formatPHP(currentLimit)} cap.`,
                });
                continue;
            }

            // CASE 2: Consistently under-utilized budget -> SUGGEST TRIM / REALLOCATE
            if (monthsObserved >= 1 && forecastRatio <= 0.55 && currentLimit - recommendedLimit >= 150) {
                const trimmedLimit = roundToNearest50(Math.max(mlForecast * 1.2, currentSpend * 1.25, 200));
                if (currentLimit - trimmedLimit >= 150) {
                    const delta = trimmedLimit - currentLimit; // negative
                    suggestions.push({
                        id: `dec-${category}`,
                        category,
                        action: "decrease",
                        priority: 3,
                        currentLimit,
                        suggestedLimit: trimmedLimit,
                        delta,
                        currentSpend,
                        mlForecast: Number(mlForecast.toFixed(2)),
                        slope: Number(slope.toFixed(2)),
                        monthsObserved,
                        confidence,
                        thresholdPct: Number(budgetObj.alert_threshold_pct) || 80,
                        reason: `Average spend forecasts ${formatPHP(mlForecast)} (${Math.round(forecastRatio * 100)}% of limit). Trimming frees ${formatPHP(Math.abs(delta))} for higher-spend categories or savings.`,
                    });
                }
            }
        } else if (mlForecast >= 300) {
            // CASE 3: Significant spending with NO budget yet -> SUGGEST CREATING ONE
            suggestions.push({
                id: `new-${category}`,
                category,
                action: "create",
                priority: 2,
                currentLimit: 0,
                suggestedLimit: recommendedLimit,
                delta: recommendedLimit,
                currentSpend,
                mlForecast: Number(mlForecast.toFixed(2)),
                slope: Number(slope.toFixed(2)),
                monthsObserved,
                confidence,
                thresholdPct: 80,
                reason: `Unbudgeted category with forecasted spend of ${formatPHP(mlForecast)} across ${monthsObserved} month(s). Setting a cap helps track overspending early.`,
            });
        }
    }

    // Sort: Increases first (highest delta), then Create, then Trim/Reallocate
    suggestions.sort((a, b) => a.priority - b.priority || Math.abs(b.delta) - Math.abs(a.delta));

    const totalIncreaseNeeded = suggestions
        .filter((s) => s.action === "increase")
        .reduce((sum, s) => sum + s.delta, 0);
    const totalFreedByTrim = suggestions
        .filter((s) => s.action === "decrease")
        .reduce((sum, s) => sum + Math.abs(s.delta), 0);

    return {
        suggestions,
        totalIncreaseNeeded,
        totalFreedByTrim,
        targetMonth,
    };
}
