# Pennywise v3.2 — Modular Personal Finance Web App (PHP)

## What's New in v3.2
- **✨ Review ML Budget Suggestions (`js/ml-budget-advisor.js` & `js/views/suggestions-view.js`):**
  - Accessible from both the **Dashboard** (`Dynamic Budgets` card) and **Budgets & Categories** view with a live recommendation badge.
  - Uses **Exponentially Weighted Moving Average (EWMA)** + **Ordinary Least Squares (OLS) Linear Regression** + volatility-buffered pacing across months to suggest when a high-spend category (like **Food & Dining**) needs a **Budget Increase**, when an unbudgeted category needs a **Starter Cap**, or when an under-used category can **Trim & Reallocate** PHP funds.
  - Supports **1-click Apply**, **Dismiss**, and **Apply All Suggestions**.
- Includes all v3.1 features: Global Month Switcher, Monthly History & Archive view, Supabase `GRANT` fix, Custom Categories CRUD, Admin Cross-User Feedback RLS, Password Reset, and Transaction Filtering.

## Run Locally on Windows (PowerShell)
```powershell
cd path\to\pennywise-app-v3.2
python -m http.server 5500
# OR: npx serve -l 5500
```
Open **http://localhost:5500**.
