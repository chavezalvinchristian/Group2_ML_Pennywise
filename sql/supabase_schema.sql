-- ============================================================================
-- PENNYWISE v2.0 — Supabase PostgreSQL Schema & Row-Level Security (RLS)
-- Matches Group 2 System Proposal Documentation (Section 6.2 ERD)
-- Includes:
--   • 8 normalized tables with Philippine Peso NUMERIC(12,2) precision
--   • Auto-profile trigger on Supabase Auth signup
--   • Explicit per-user SQL DELETE policy for Transaction CRUD & Clear All
--   • Custom Categories CRUD per user
--   • Cross-user Admin SELECT policies for Feedback & Profile Audit
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS PROFILE (Linked 1:1 with Supabase auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users_profile (
    user_id        UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name      VARCHAR(100) NOT NULL DEFAULT 'Pennywise User',
    email          VARCHAR(120) NOT NULL,
    role           VARCHAR(20)  NOT NULL DEFAULT 'Student'
                   CHECK (role IN ('Student', 'Parent', 'Admin')),
    currency_code  CHAR(3)      NOT NULL DEFAULT 'PHP',
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES (Custom User-Defined Expense & Income Categories)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
    category_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    name           VARCHAR(60) NOT NULL,
    type           VARCHAR(10) NOT NULL CHECK (type IN ('income', 'expense')),
    icon_key       VARCHAR(40) NOT NULL DEFAULT 'tag',
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, name, type)
);

-- ----------------------------------------------------------------------------
-- 3. TRANSACTIONS (Core PHP Financial Ledger + Naive Bayes Metadata)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
    transaction_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    category_name     VARCHAR(60) NOT NULL,
    amount_php        NUMERIC(12,2) NOT NULL CHECK (amount_php >= 0),
    description       TEXT NOT NULL,
    tx_type           VARCHAR(10) NOT NULL CHECK (tx_type IN ('income', 'expense')),
    tx_date           DATE NOT NULL DEFAULT CURRENT_DATE,
    ml_predicted_cat  VARCHAR(60),
    ml_confidence     NUMERIC(4,3),
    is_user_corrected BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON public.transactions(user_id, tx_date DESC);

-- ----------------------------------------------------------------------------
-- 4. BUDGETS (Dynamic Monthly Limits & Overspending Thresholds)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.budgets (
    budget_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    category_name        VARCHAR(60) NOT NULL,
    monthly_limit_php    NUMERIC(12,2) NOT NULL CHECK (monthly_limit_php > 0),
    alert_threshold_pct  INTEGER NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 10 AND 100),
    period_month         CHAR(7) NOT NULL, -- Format: YYYY-MM
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, category_name, period_month)
);

-- ----------------------------------------------------------------------------
-- 5. SAVINGS GOALS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.savings_goals (
    goal_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    goal_name          VARCHAR(80) NOT NULL,
    target_amount_php  NUMERIC(12,2) NOT NULL CHECK (target_amount_php > 0),
    current_amount_php NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (current_amount_php >= 0),
    target_date        DATE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. RECURRING TRANSACTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recurring_transactions (
    recurring_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    description     TEXT NOT NULL,
    category_name   VARCHAR(60) NOT NULL,
    amount_php      NUMERIC(12,2) NOT NULL CHECK (amount_php >= 0),
    tx_type         VARCHAR(10) NOT NULL CHECK (tx_type IN ('income', 'expense')),
    frequency       VARCHAR(10) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
    next_run_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. ML TRAINING SAMPLES (Persisted Naive Bayes User Overrides)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ml_training_samples (
    sample_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    token_text          TEXT NOT NULL,
    assigned_category   VARCHAR(60) NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. USER FEEDBACK & EVALUATION MODULE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_feedback (
    feedback_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES public.users_profile(user_id) ON DELETE CASCADE,
    rating         SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comments       TEXT NOT NULL,
    submitted_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- HELPER FUNCTIONS: AUTO-PROFILE TRIGGER & NON-RECURSIVE ADMIN CHECK
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users_profile (user_id, full_name, email, role, currency_code)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'role', 'Student'),
        'PHP'
    )
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- SECURITY DEFINER helper prevents infinite RLS recursion when checking Admin role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM public.users_profile
        WHERE user_id = auth.uid()
          AND role = 'Admin'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS), PER-USER SQL DELETE & ADMIN AUDIT POLICIES
-- ============================================================================
ALTER TABLE public.users_profile          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_goals          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_training_samples    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedback          ENABLE ROW LEVEL SECURITY;

-- Users Profile Policies (Per-User + Admin Read-All for Audit)
DROP POLICY IF EXISTS "Users read own profile"    ON public.users_profile;
DROP POLICY IF EXISTS "Admins read all profiles"  ON public.users_profile;
DROP POLICY IF EXISTS "Users insert own profile"  ON public.users_profile;
DROP POLICY IF EXISTS "Users update own profile"  ON public.users_profile;

CREATE POLICY "Users read own profile"   ON public.users_profile FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all profiles" ON public.users_profile FOR SELECT USING (public.is_admin());
CREATE POLICY "Users insert own profile" ON public.users_profile FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own profile" ON public.users_profile FOR UPDATE USING (auth.uid() = user_id);

-- Transactions Policies (Explicit Per-User SQL DELETE Policy for CRUD & Clear All)
DROP POLICY IF EXISTS "Users read own transactions"   ON public.transactions;
DROP POLICY IF EXISTS "Users insert own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users update own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users delete own transactions" ON public.transactions;

CREATE POLICY "Users read own transactions"   ON public.transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own transactions" ON public.transactions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own transactions" ON public.transactions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own transactions" ON public.transactions FOR DELETE USING (auth.uid() = user_id);

-- Custom Categories Policies (Full Per-User CRUD)
DROP POLICY IF EXISTS "Users manage own categories" ON public.categories;
CREATE POLICY "Users manage own categories" ON public.categories
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Budgets Policies
DROP POLICY IF EXISTS "Users manage own budgets" ON public.budgets;
CREATE POLICY "Users manage own budgets" ON public.budgets
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Savings Goals Policies
DROP POLICY IF EXISTS "Users manage own savings goals" ON public.savings_goals;
CREATE POLICY "Users manage own savings goals" ON public.savings_goals
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Recurring Transactions Policies
DROP POLICY IF EXISTS "Users manage own recurring" ON public.recurring_transactions;
CREATE POLICY "Users manage own recurring" ON public.recurring_transactions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ML Training Samples Policies
DROP POLICY IF EXISTS "Users manage own ml samples" ON public.ml_training_samples;
CREATE POLICY "Users manage own ml samples" ON public.ml_training_samples
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- User Feedback Policies (Users manage own rows + Admins can read ALL pilot feedback)
DROP POLICY IF EXISTS "Users manage own feedback"  ON public.user_feedback;
DROP POLICY IF EXISTS "Users read own feedback"    ON public.user_feedback;
DROP POLICY IF EXISTS "Admins read all feedback"   ON public.user_feedback;
DROP POLICY IF EXISTS "Users insert own feedback"  ON public.user_feedback;
DROP POLICY IF EXISTS "Users delete own feedback"  ON public.user_feedback;

CREATE POLICY "Users read own feedback"   ON public.user_feedback FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all feedback"  ON public.user_feedback FOR SELECT USING (public.is_admin());
CREATE POLICY "Users insert own feedback" ON public.user_feedback FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own feedback" ON public.user_feedback FOR DELETE USING (auth.uid() = user_id);
-- ============================================================================
-- TABLE & FUNCTION GRANTS FOR SUPABASE `authenticated` ROLE
-- Prevents PostgreSQL 42501 ("permission denied for table users_profile").
-- Row-Level Security (RLS) policies above still isolate every user's rows.
-- ============================================================================
GRANT USAGE ON SCHEMA public TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.users_profile,
    public.categories,
    public.transactions,
    public.budgets,
    public.savings_goals,
    public.recurring_transactions,
    public.ml_training_samples,
    public.user_feedback
TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
