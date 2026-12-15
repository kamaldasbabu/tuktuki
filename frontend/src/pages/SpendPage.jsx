import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Download,
  Trash2,
  Edit3,
  X,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  CreditCard,
  Smartphone,
  Banknote,
  Building2,
  Filter,
  Wallet,
  Check,
  Tag
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../api.js';

// ============================================================================
// CONSTANTS & EXPANDED CATEGORY DROPDOWNS
// ============================================================================

export const EXPENSE_CATEGORIES = [
  'Groceries & Vegetables',
  'Dining & Outside Food',
  'Rent & Housing',
  'Bills & Utilities',
  'Fuel & Commute',
  'Travel & Outing',
  'Shopping & Clothing',
  'Health & Medical',
  'Fitness & Wellness',
  'Education & Books',
  'Subscriptions & OTT',
  'EMI & Loan',
  'Insurance & Tax',
  'Family & Gifts',
  'Personal Care',
  'Home Maintenance',
  'Entertainment',
  'Other',
  'Custom Category...'
];

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance / Consulting',
  'Business Profit',
  'Investments & Dividends',
  'Bank Interest',
  'Rental Income',
  'Bonus / Incentive',
  'Refund / Cashback',
  'Gift Received',
  'Other',
  'Custom Category...'
];

const PAYMENT_MODES = ['UPI', 'Card', 'Cash', 'NetBanking'];

const CATEGORY_COLORS = {
  'Groceries & Vegetables': '#10b981',
  Groceries: '#10b981',
  'Dining & Outside Food': '#f97316',
  Dining: '#f97316',
  'Rent & Housing': '#6366f1',
  'Bills & Utilities': '#3b82f6',
  'Fuel & Commute': '#8b5cf6',
  'Fuel & Travel': '#8b5cf6',
  'Travel & Outing': '#06b6d4',
  'Shopping & Clothing': '#ec4899',
  Shopping: '#ec4899',
  'Health & Medical': '#14b8a6',
  Health: '#14b8a6',
  'Fitness & Wellness': '#22c55e',
  'Education & Books': '#eab308',
  'Subscriptions & OTT': '#a855f7',
  'EMI & Loan': '#ef4444',
  'Insurance & Tax': '#0284c7',
  'Family & Gifts': '#f43f5e',
  'Personal Care': '#d946ef',
  'Home Maintenance': '#78716c',
  Entertainment: '#f59e0b',
  Other: '#64748b'
};

const FALLBACK_PALETTE = [
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#06b6d4',
  '#6366f1',
  '#84cc16'
];

const getCategoryColor = (cat, index = 0) =>
  CATEGORY_COLORS[cat] || FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];

// ============================================================================
// LOCAL DATE & CURRENCY HELPERS (Zero UTC Timezone Shift)
// ============================================================================

const getLocalTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

const formatDateReadable = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatMonthLabel = (yyyyMm) => {
  if (!yyyyMm) return 'All Time';
  const [y, m] = yyyyMm.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });
};

// ============================================================================
// MAIN SPEND ANALYZER PAGE COMPONENT
// ============================================================================

export default function SpendPage({
  transactions = [],
  setTransactions,
  monthlyBudget = 45000,
  setMonthlyBudget,
  darkMode = false,
  gradientCSS = 'linear-gradient(135deg, #f59e0b, #ea580c)',
  gradientConfig,
  notify,
  showToast
}) {
  const toast = notify || showToast || (() => {});
  const todayISO = getLocalTodayISO();

  // Period & Ledger Filter State
  const [selectedMonth, setSelectedMonth] = useState(todayISO.slice(0, 7)); // e.g. "2026-12" or "" for All
  const [filterType, setFilterType] = useState('all'); // 'all' | 'expense' | 'income'
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterPaymentMode, setFilterPaymentMode] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Log Form State
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit & Delete Modal State
  const [editingTxn, setEditingTxn] = useState(null);
  const [editType, setEditType] = useState('expense');
  const [editAmount, setEditAmount] = useState('');
  const [editSelectedCategory, setEditSelectedCategory] = useState('');
  const [editCustomCategory, setEditCustomCategory] = useState('');
  const [editPaymentMode, setEditPaymentMode] = useState('UPI');
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  // ==========================================================================
  // SAFE API HELPERS
  // ==========================================================================

  const createTxnApi = async (payload) => {
    if (api?.createTransaction) return api.createTransaction(payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const updateTxnApi = async (id, payload) => {
    if (api?.updateTransaction) return api.updateTransaction(id, payload);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/transactions/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  const deleteTxnApi = async (id) => {
    if (api?.deleteTransaction) return api.deleteTransaction(id);
    const token = localStorage.getItem('lifelog_token');
    const res = await fetch(`/api/transactions/${id}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  };

  // ==========================================================================
  // AGGREGATIONS & CHART DATA
  // ==========================================================================

  // All unique categories present in the user's ledger + preset categories (for filter dropdown)
  const allFilterableCategories = useMemo(() => {
    const set = new Set([
      ...EXPENSE_CATEGORIES.filter((c) => c !== 'Custom Category...'),
      ...INCOME_CATEGORIES.filter((c) => c !== 'Custom Category...'),
      ...transactions.map((t) => t.category).filter(Boolean)
    ]);
    return ['All', ...Array.from(set)];
  }, [transactions]);

  // Transactions scoped to selected month (or all time if selectedMonth === '')
  const periodTxns = useMemo(() => {
    if (!selectedMonth) return transactions;
    return transactions.filter((t) => String(t.date).startsWith(selectedMonth));
  }, [transactions, selectedMonth]);

  // KPIs, Category Breakdown, and Payment Mode Breakdown
  const analytics = useMemo(() => {
    const totalIncome = periodTxns
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const totalExpense = periodTxns
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const netSavings = totalIncome - totalExpense;
    const budgetPct =
      monthlyBudget > 0 ? Math.min(100, Math.round((totalExpense / monthlyBudget) * 100)) : 0;
    const isOverBudget = monthlyBudget > 0 && totalExpense > monthlyBudget;

    // Expense breakdown by category
    const catTotals = {};
    periodTxns
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const key = t.category || 'Other';
        catTotals[key] = (catTotals[key] || 0) + (Number(t.amount) || 0);
      });

    const categoryBreakdown = Object.entries(catTotals)
      .map(([name, value], idx) => ({
        name,
        value,
        pct: totalExpense > 0 ? Math.round((value / totalExpense) * 100) : 0,
        color: getCategoryColor(name, idx)
      }))
      .sort((a, b) => b.value - a.value);

    // Expense breakdown by payment mode
    const modeTotals = { UPI: 0, Card: 0, Cash: 0, NetBanking: 0 };
    periodTxns
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const m = t.paymentMode || 'UPI';
        modeTotals[m] = (modeTotals[m] || 0) + (Number(t.amount) || 0);
      });

    // Last 6 months trend (Income vs Expense)
    const [baseY, baseM] = (selectedMonth || todayISO.slice(0, 7)).split('-').map(Number);
    const sixMonthTrend = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(baseY, baseM - 1 - i, 1);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      const monthRows = transactions.filter((t) => String(t.date).startsWith(ym));
      sixMonthTrend.push({
        month: label,
        expense: monthRows
          .filter((t) => t.type === 'expense')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0),
        income: monthRows
          .filter((t) => t.type === 'income')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0)
      });
    }

    return {
      totalIncome,
      totalExpense,
      netSavings,
      budgetPct,
      isOverBudget,
      categoryBreakdown,
      modeTotals,
      sixMonthTrend
    };
  }, [periodTxns, transactions, monthlyBudget, selectedMonth, todayISO]);

  // Visible Ledger Rows (applying Type, Category, Payment Mode, and Search filters)
  const visibleTxns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...periodTxns]
      .filter((t) => {
        if (filterType !== 'all' && t.type !== filterType) return false;
        if (filterCategory !== 'All' && t.category !== filterCategory) return false;
        if (filterPaymentMode !== 'All' && t.paymentMode !== filterPaymentMode) return false;
        if (!q) return true;
        return (
          (t.category || '').toLowerCase().includes(q) ||
          (t.note || '').toLowerCase().includes(q) ||
          (t.paymentMode || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.id) - Number(a.id));
  }, [periodTxns, filterType, filterCategory, filterPaymentMode, searchQuery]);

  // ==========================================================================
  // HANDLERS
  // ==========================================================================

  const handleTypeSwitch = (nextType) => {
    setType(nextType);
    setSelectedCategory(nextType === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
    setCustomCategory('');
  };

  const handleAddTransaction = async (e) => {
    e.preventDefault();
    const numericAmt = Number(amount);
    if (!numericAmt || numericAmt <= 0) {
      toast('Please enter a valid amount greater than ₹0.');
      return;
    }

    const finalCategory =
      selectedCategory === 'Custom Category...' ? customCategory.trim() : selectedCategory;

    if (!finalCategory) {
      toast('Please enter a custom category name.');
      return;
    }

    try {
      setSubmitting(true);
      const created = await createTxnApi({
        date: date || todayISO,
        type,
        amount: numericAmt,
        category: finalCategory,
        paymentMode,
        note: note.trim() || finalCategory
      });

      setTransactions((prev) => [created, ...prev]);
      setAmount('');
      setNote('');
      setCustomCategory('');
      toast(`Logged ${type === 'income' ? 'income' : 'expense'} of ${formatINR(numericAmt)} (${finalCategory}).`);
    } catch (err) {
      toast(`Failed to add transaction: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (txn) => {
    setEditingTxn(txn);
    setEditType(txn.type);
    setEditAmount(String(txn.amount));
    const list = txn.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (list.includes(txn.category) && txn.category !== 'Custom Category...') {
      setEditSelectedCategory(txn.category);
      setEditCustomCategory('');
    } else {
      setEditSelectedCategory('Custom Category...');
      setEditCustomCategory(txn.category || '');
    }
    setEditPaymentMode(txn.paymentMode || 'UPI');
    setEditDate(txn.date || todayISO);
    setEditNote(txn.note || '');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTxn) return;
    const numericAmt = Number(editAmount);
    if (!numericAmt || numericAmt <= 0) {
      toast('Amount must be greater than ₹0.');
      return;
    }
    const finalCat =
      editSelectedCategory === 'Custom Category...'
        ? editCustomCategory.trim()
        : editSelectedCategory;
    if (!finalCat) {
      toast('Category is required.');
      return;
    }

    try {
      setSubmitting(true);
      const updated = await updateTxnApi(editingTxn.id, {
        type: editType,
        amount: numericAmt,
        category: finalCat,
        paymentMode: editPaymentMode,
        date: editDate,
        note: editNote.trim() || finalCat
      });
      setTransactions((prev) => prev.map((t) => (t.id === editingTxn.id ? updated : t)));
      setEditingTxn(null);
      toast('Transaction updated.');
    } catch (err) {
      toast(`Update failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTxnApi(deleteTarget.id);
      setTransactions((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast('Transaction deleted.');
    } catch (err) {
      toast(`Delete failed: ${err.message}`);
    }
  };

  const handleBudgetBlur = async () => {
    if (api?.updateSetting) {
      try {
        await api.updateSetting('monthly_budget', monthlyBudget);
      } catch {
        // Ignore silent background save error
      }
    }
  };

  const exportCSV = () => {
    const header = 'Date,Type,Category,PaymentMode,Amount,Note\n';
    const rows = visibleTxns
      .map(
        (t) =>
          `${t.date},${t.type},"${String(t.category || '').replace(/"/g, '""')}",${t.paymentMode},${
            t.amount
          },"${String(t.note || '').replace(/"/g, '""')}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lifelog_spend_${selectedMonth || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${visibleTxns.length} transactions to CSV.`);
  };

  const getPaymentIcon = (mode) => {
    if (mode === 'UPI') return <Smartphone className="w-3.5 h-3.5" />;
    if (mode === 'Card') return <CreditCard className="w-3.5 h-3.5" />;
    if (mode === 'Cash') return <Banknote className="w-3.5 h-3.5" />;
    return <Building2 className="w-3.5 h-3.5" />;
  };

  const activeCategoryDropdown = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const editCategoryDropdown = editType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  return (
    <div className="space-y-6">
      {/* ================= PERIOD SELECTOR BAR ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span>Spend &amp; Cashflow Analyzer — {formatMonthLabel(selectedMonth)}</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Track expenses &amp; income by category, payment mode, and monthly budget.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
          />
          <button
            type="button"
            onClick={() => setSelectedMonth(selectedMonth ? '' : todayISO.slice(0, 7))}
            style={!selectedMonth ? { background: gradientCSS } : undefined}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              !selectedMonth
                ? 'text-white shadow-xs'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {selectedMonth ? 'View All Time' : 'Showing All Time'}
          </button>
        </div>
      </div>

      {/* ================= 4 KPI CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Income</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {formatINR(analytics.totalIncome)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Total Spend</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {formatINR(analytics.totalExpense)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Net Savings</span>
            <PiggyBank className="w-4 h-4 text-amber-500" />
          </div>
          <p
            className={`text-2xl font-bold mt-1 ${
              analytics.netSavings < 0 ? 'text-rose-600 dark:text-rose-400' : ''
            }`}
          >
            {formatINR(analytics.netSavings)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-stone-500">
            <span>Monthly Budget (₹)</span>
            <span
              className={`font-bold ${
                analytics.isOverBudget ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {analytics.budgetPct}%
            </span>
          </div>
          <input
            type="number"
            min="0"
            step="500"
            value={monthlyBudget}
            onChange={(e) => setMonthlyBudget && setMonthlyBudget(Number(e.target.value) || 0)}
            onBlur={handleBudgetBlur}
            className="mt-1 w-full text-xl font-bold bg-transparent border-b border-dashed border-stone-300 dark:border-stone-700 focus:outline-none"
          />
          <div className="mt-2 h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <div
              style={{
                width: `${analytics.budgetPct}%`,
                background: analytics.isOverBudget ? '#e11d48' : gradientCSS
              }}
              className="h-full rounded-full transition-all duration-300"
            />
          </div>
        </div>
      </div>

      {/* ================= QUICK LOG TRANSACTION FORM ================= */}
      <form
        onSubmit={handleAddTransaction}
        className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-base">Log Expense or Income</h3>
          <div className="flex gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
            {['expense', 'income'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeSwitch(t)}
                style={type === t ? { background: gradientCSS } : undefined}
                className={`px-3.5 py-1 rounded-lg text-xs font-semibold capitalize transition-all ${
                  type === t ? 'text-white shadow-xs' : 'text-stone-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Amount */}
          <div>
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">
              Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              required
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 450"
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-semibold"
            />
          </div>

          {/* Category Dropdown */}
          <div>
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">
              Category <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
            >
              {activeCategoryDropdown.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Mode Dropdown */}
          <div>
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Date */}
          <div>
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
            />
          </div>

          {/* Note */}
          <div>
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">Note (Optional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Monthly vegetables"
              className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
            />
          </div>
        </div>

        {/* Custom Category Input (shown when "Custom Category..." is picked) */}
        {selectedCategory === 'Custom Category...' && (
          <div className="max-w-sm">
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">
              Custom Category Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Type your custom category..."
              className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-stone-800 text-sm"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Payment Mode Quick Summary Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            {PAYMENT_MODES.map((mode) => (
              <span
                key={mode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 font-medium"
              >
                {getPaymentIcon(mode)}
                <span>{mode}:</span>
                <strong className="text-stone-800 dark:text-stone-200">
                  {formatINR(analytics.modeTotals[mode] || 0)}
                </strong>
              </span>
            ))}
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{ background: gradientCSS }}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-white text-sm font-semibold shadow-xs hover:opacity-95 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving...' : `Add ${type === 'income' ? 'Income' : 'Expense'}`}</span>
          </button>
        </div>
      </form>

      {/* ================= CHARTS & CATEGORY BREAKDOWN ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Donut + Ranked Bars */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base">Spend by Category</h3>
            <span className="text-xs text-stone-500">
              {analytics.categoryBreakdown.length} categories
            </span>
          </div>

          {analytics.categoryBreakdown.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-stone-500">
              No expenses recorded for this period.
            </div>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {analytics.categoryBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatINR(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Ranked Category Bars (Clickable to filter ledger) */}
              <div className="space-y-2.5 pt-2 border-t border-stone-100 dark:border-stone-800 max-h-52 overflow-y-auto pr-1">
                {analytics.categoryBreakdown.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() =>
                      setFilterCategory((prev) => (prev === cat.name ? 'All' : cat.name))
                    }
                    className={`w-full text-left p-2 rounded-xl transition-colors ${
                      filterCategory === cat.name
                        ? 'bg-amber-50 dark:bg-amber-950/30 ring-1 ring-amber-400'
                        : 'hover:bg-stone-50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                      <span className="font-bold shrink-0">
                        {formatINR(cat.value)}{' '}
                        <span className="text-stone-400 font-normal">({cat.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                        className="h-full rounded-full"
                      />
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* 6-Month Income vs Expense Trend */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-base mb-1">6-Month Income vs Spend Trend</h3>
            <p className="text-xs text-stone-500 mb-4">
              Compare monthly cash inflow against total expenses.
            </p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.sixMonthTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#292524' : '#e7e5e4'} />
                  <XAxis dataKey="month" stroke={darkMode ? '#a8a29e' : '#57534e'} fontSize={12} />
                  <YAxis stroke={darkMode ? '#a8a29e' : '#57534e'} fontSize={12} />
                  <Tooltip formatter={(val) => formatINR(val)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    name="Income"
                    dataKey="income"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    name="Expense"
                    dataKey="expense"
                    fill={gradientConfig?.c1 || '#f59e0b'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* ================= FILTERABLE LEDGER TABLE ================= */}
      <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-base mr-1">Transactions Ledger</h3>
            <div className="flex gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
              {['all', 'expense', 'income'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilterType(f)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                    filterType === f
                      ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                      : 'text-stone-500'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 sm:flex-none sm:w-48">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search note or category..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs focus:outline-none"
              />
            </div>

            {/* Category Filter Dropdown */}
            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-stone-400 hidden sm:inline" />
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
              >
                {allFilterableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Mode Filter */}
            <select
              value={filterPaymentMode}
              onChange={(e) => setFilterPaymentMode(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-semibold"
            >
              <option value="All">All Modes</option>
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <button
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {/* Ledger Rows */}
        {visibleTxns.length === 0 ? (
          <div className="py-10 text-center text-sm text-stone-500">
            No transactions match the active filters.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {visibleTxns.map((txn) => (
              <div
                key={txn.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-start gap-3">
                  <span
                    className="w-3 h-3 rounded-full mt-1.5 shrink-0"
                    style={{
                      backgroundColor:
                        txn.type === 'income' ? '#10b981' : getCategoryColor(txn.category)
                    }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold truncate">{txn.note || txn.category}</p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                        <Tag className="w-3 h-3" /> {txn.category}
                      </span>
                      {txn.taskId && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          Synced from Task
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-500 mt-1">
                      <span>{formatDateReadable(txn.date)}</span>
                      <span className="inline-flex items-center gap-1">
                        • {getPaymentIcon(txn.paymentMode)} {txn.paymentMode}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <span
                    className={`text-sm font-bold mr-1 ${
                      txn.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {txn.type === 'income' ? '+' : '-'}
                    {formatINR(txn.amount)}
                  </span>

                  <button
                    onClick={() => openEditModal(txn)}
                    className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                    title="Edit transaction"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setDeleteTarget(txn)}
                    className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Delete transaction"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================= EDIT TRANSACTION MODAL ================= */}
      {editingTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Transaction</h3>
              <button
                onClick={() => setEditingTxn(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
                {['expense', 'income'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setEditType(t);
                      setEditSelectedCategory(
                        t === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]
                      );
                    }}
                    style={editType === t ? { background: gradientCSS } : undefined}
                    className={`py-1.5 rounded-lg text-xs font-semibold capitalize ${
                      editType === t ? 'text-white' : 'text-stone-500'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">Category</label>
                <select
                  value={editSelectedCategory}
                  onChange={(e) => setEditSelectedCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm font-medium"
                >
                  {editCategoryDropdown.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {editSelectedCategory === 'Custom Category...' && (
                <div>
                  <label className="text-xs font-semibold text-stone-500 block mb-1">
                    Custom Category Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustomCategory}
                    onChange={(e) => setEditCustomCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">Payment Mode</label>
                <select
                  value={editPaymentMode}
                  onChange={(e) => setEditPaymentMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-500 block mb-1">Note</label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTxn(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{ background: gradientCSS }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl max-w-sm w-full p-6 shadow-2xl">
            <h3 className="text-base font-bold">Delete Transaction?</h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-1.5">
              Remove <strong>{deleteTarget.note || deleteTarget.category}</strong> (
              {formatINR(deleteTarget.amount)})? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}