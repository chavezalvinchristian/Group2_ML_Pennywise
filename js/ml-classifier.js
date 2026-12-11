/**
 * js/ml-classifier.js
 * Lightweight Client-Side Multinomial Naive Bayes Category Suggestion Model.
 *
 * Features:
 *  - Pre-seeded with localized Philippine & campus vocabulary (Jollibee, Jeepney, Meralco, Karinderya, etc.)
 *  - Laplace smoothing (+1) to prevent zero-probability issues on unseen words
 *  - Returns top suggested category + normalized confidence score (0.00 - 1.00)
 *  - Supports live incremental retraining whenever a user overrides a suggested category
 */

const SEED_TRAINING_DATA = [
    // Food & Dining
    ["jollibee lunch meal chickenjoy burger", "Food & Dining"],
    ["mcdo mcdo breakfast fries coffee", "Food & Dining"],
    ["karinderya ulam rice merienda canteen", "Food & Dining"],
    ["bonchon bibimbowl mandu dinner foodpanda grabfood", "Food & Dining"],
    ["groceries puregold sm supermarket snacks bread milk eggs", "Food & Dining"],
    ["milk tea coffee starbucks bakery water canteen lunch", "Food & Dining"],

    // Transport
    ["jeepney fare commute tricycle pedicab", "Transport"],
    ["lrt mrt beep card train station bus fare", "Transport"],
    ["angkas joyride moveit grab car taxi ride", "Transport"],
    ["gasoline fuel parking toll pamasahe", "Transport"],

    // Utilities
    ["meralco electricity electric bill kuryente", "Utilities"],
    ["maynilad manila water bill tubig", "Utilities"],
    ["pldt converge globe fiber internet wifi load data", "Utilities"],
    ["smart prepaid load sim promo mobile plan rent", "Utilities"],

    // School & Supplies
    ["sti tuition exam permit school fee uniform", "School & Supplies"],
    ["printing photocopy bond paper notebook ballpen folder", "School & Supplies"],
    ["book textbook project materials binding thesis", "School & Supplies"],
    ["national book store school supplies index card", "School & Supplies"],

    // Shopping
    ["shopee lazada checkout parcel delivery order", "Shopping"],
    ["shirt shoes clothes uniqlo mall department store", "Shopping"],
    ["skincare cleanser sunscreen shampoo soap toiletries", "Shopping"],
    ["keyboard mouse ssd cables gadget accessories", "Shopping"],

    // Entertainment
    ["cinema movie ticket sm grand central popcorn", "Entertainment"],
    ["netflix spotify youtube premium steam game robux", "Entertainment"],
    ["arcade bowling hangout outing concert", "Entertainment"],

    // Health
    ["mercury drug watsons pharmacy medicine vitamins", "Health"],
    ["clinic checkup dentist doctor hospital gym membership", "Health"],

    // Income / Allowance
    ["allowance baon weekly stipend parents", "Income / Allowance"],
    ["salary payroll sweldo paycheck bonus", "Income / Allowance"],
    ["printing service income freelance commission payout", "Income / Allowance"],
];

export class NaiveBayesClassifier {
    constructor() {
        this.classDocCounts = {};
        this.classWordCounts = {};
        this.wordFreqByClass = {};
        this.vocabulary = new Set();
        this.totalDocs = 0;
        this.userSamplesCount = 0;

        this.loadSeedData();
    }

    /**
     * Converts raw transaction description into clean lowercase tokens.
     */
    tokenize(text) {
        return String(text || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((tok) => tok.length >= 2);
    }

    /**
     * Resets model state to base Philippine/campus seed data so switching user accounts
     * never leaks one user's personal overrides into another user's session.
     */
    reset() {
        this.classDocCounts = {};
        this.classWordCounts = {};
        this.wordFreqByClass = {};
        this.vocabulary = new Set();
        this.totalDocs = 0;
        this.userSamplesCount = 0;
        this.loadSeedData();
    }

    loadSeedData() {
        for (const [text, category] of SEED_TRAINING_DATA) {
            this.train(text, category, false);
        }
    }

    /**
     * Loads persisted user overrides from PostgreSQL / Local Demo DB.
     */
    hydrateUserSamples(samples = []) {
        for (const sample of samples) {
            if (sample.token_text && sample.assigned_category) {
                // Weight personal overrides slightly stronger (2x) so the model adapts quickly
                this.train(sample.token_text, sample.assigned_category, true);
                this.train(sample.token_text, sample.assigned_category, false);
            }
        }
    }

    /**
     * Incrementally trains the Naive Bayes model on a single description -> category pair.
     */
    train(text, category, countAsUserSample = true) {
        const tokens = this.tokenize(text);
        if (!tokens.length || !category) return;

        this.classDocCounts[category] = (this.classDocCounts[category] || 0) + 1;
        this.classWordCounts[category] = this.classWordCounts[category] || 0;
        this.wordFreqByClass[category] = this.wordFreqByClass[category] || {};
        this.totalDocs += 1;

        if (countAsUserSample) {
            this.userSamplesCount += 1;
        }

        for (const tok of tokens) {
            this.vocabulary.add(tok);
            this.wordFreqByClass[category][tok] = (this.wordFreqByClass[category][tok] || 0) + 1;
            this.classWordCounts[category] += 1;
        }
    }

    /**
     * Predicts the best category and confidence score using log-probabilities + softmax.
     */
    predict(text) {
        const tokens = this.tokenize(text);
        const classes = Object.keys(this.classDocCounts);

        if (!tokens.length || !classes.length) {
            return { category: "Other", confidence: 0, matchedTokens: 0 };
        }

        const vocabSize = Math.max(this.vocabulary.size, 1);
        const matchedTokens = tokens.filter((t) => this.vocabulary.has(t)).length;

        if (matchedTokens === 0) {
            return { category: "Other", confidence: 0.25, matchedTokens: 0 };
        }

        const logScores = {};
        let maxLogScore = -Infinity;

        for (const cls of classes) {
            // Prior: log P(c)
            let score = Math.log(this.classDocCounts[cls] / this.totalDocs);
            const totalWordsInClass = this.classWordCounts[cls];
            const classWords = this.wordFreqByClass[cls];

            // Likelihood with Laplace smoothing: log P(w|c)
            for (const tok of tokens) {
                const count = classWords[tok] || 0;
                score += Math.log((count + 1) / (totalWordsInClass + vocabSize));
            }

            logScores[cls] = score;
            if (score > maxLogScore) maxLogScore = score;
        }

        // Convert log-scores to normalized probabilities via numerically stable softmax
        let expSum = 0;
        const probs = {};
        for (const cls of classes) {
            const e = Math.exp(logScores[cls] - maxLogScore);
            probs[cls] = e;
            expSum += e;
        }

        let bestCat = "Other";
        let bestProb = 0;
        for (const cls of classes) {
            const p = probs[cls] / expSum;
            if (p > bestProb) {
                bestProb = p;
                bestCat = cls;
            }
        }

        return {
            category: bestCat,
            confidence: Number(bestProb.toFixed(3)),
            matchedTokens,
        };
    }

    getStats() {
        return {
            totalDocuments: this.totalDocs,
            vocabularySize: this.vocabulary.size,
            categoryCount: Object.keys(this.classDocCounts).length,
            userOverridesTrained: this.userSamplesCount,
        };
    }
}
