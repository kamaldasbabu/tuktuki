import React, { useState, useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { api } from '../api.js';

const CATEGORY_COLORS = {
  Groceries: '#10b981', Dining: '#f97316', 'Bills & Utilities': '#3b82f6',
  'Fuel & Travel': '#8b5cf6', Shopping: '#ec4899', Health: '#14b8a6', Other: '#64748b'
};

const formatINR = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);
const todayISO = () => new Date().toISOString().slice(0, 10);

export default function SpendPage({ transactions, setTransactions, gradient, gradientCSS, darkMode, notify }) {
  const [txnType, setTxnType] = useState('expense');
  const [txnAmount, setTxnAmount] = useState('');
  const [txnCategory, setTxnCategory] = useState('Groceries');
  const [txnMode, setTxnMode] = useState('UPI');
  const [txnNote, setTxnNote] = useState('');

  const today = todayISO();
  const monthPrefix = today.slice(0, 7);

  const handleAddTxn = async (e) => {
    e.preventDefault();
    if (!Number(txnAmount)) return;
    const created = await api.createTransaction({
      date: today, type: txnType, amount: Number(txnAmount), category: txnCategory, paymentMode: txnMode, note: txnNote
    });
    setTransactions([created, ...transactions]);
    setTxnAmount('');
    setTxnNote('');
    notify('Transaction logged!');
  };

  const todaySpend = useMemo(() => transactions.filter((t) => t.type === 'expense' && t.date === today).reduce((a, b) => a + b.amount, 0), [transactions, today]);
  const monthlySpend = useMemo(() => transactions.filter((t) => t.type === 'expense' && t.date.startsWith(monthPrefix)).reduce((a, b) => a + b.amount, 0), [transactions, monthPrefix]);
  const monthlyIncome = useMemo(() => transactions.filter((t) => t.type === 'income' && t.date.startsWith(monthPrefix)).reduce((a, b) => a + b.amount, 0), [transactions, monthPrefix]);

  const categoryData = useMemo(() => {
    const map = {};
    transactions.filter((t) => t.type === 'expense').forEach((t) => {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value, color: CATEGORY_COLORS[name] || '#64748b' }));
  }, [transactions]);

  const monthlyTrend = useMemo(() => {
    const map = {};
    transactions.filter((t) => t.type === 'expense').forEach((t) => {
      const m = t.date.slice(0, 7);
      map[m] = (map[m] || 0) + t.amount;
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).map(([month, expense]) => ({ month, expense }));
  }, [transactions]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">Today&apos;s Spend</p>
          <p className="text-2xl font-bold text-rose-600">{formatINR(todaySpend)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">This Month Spend</p>
          <p className="text-2xl font-bold">{formatINR(monthlySpend)}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
          <p className="text-xs text-stone-500">This Month Income</p>
          <p className="text-2xl font-bold text-emerald-600">{formatINR(monthlyIncome)}</p>
        </div>
      </div>

      <form onSubmit={handleAddTxn} className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-6 gap-3">
        <select value={txnType} onChange={(e) => setTxnType(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
          <option value="expense">Expense</option><option value="income">Income</option>
        </select>
        <input type="number" value={txnAmount} onChange={(e) => setTxnAmount(e.target.value)} placeholder="Amount (₹)" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <input value={txnCategory} onChange={(e) => setTxnCategory(e.target.value)} placeholder="Category" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <select value={txnMode} onChange={(e) => setTxnMode(e.target.value)} className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm">
          <option>UPI</option><option>Card</option><option>Cash</option><option>NetBanking</option>
        </select>
        <input value={txnNote} onChange={(e) => setTxnNote(e.target.value)} placeholder="Note" className="px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-sm" />
        <button type="submit" style={{ background: gradientCSS }} className="px-4 py-2 rounded-xl text-white text-sm font-semibold">Log</button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 h-72">
          <h3 className="font-bold mb-2">Expense Breakdown</h3>
          <ResponsiveContainer width="100%" height="85%">
            <PieChart>
              <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>
                {categoryData.map((c) => <Cell key={c.name} fill={c.color} />)}
              </Pie>
              <Tooltip formatter={(v) => formatINR(v)} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 h-72">
          <h3 className="font-bold mb-2">Monthly Spend Trend</h3>
          <ResponsiveContainer width="100%" height="85%">
            <BarChart data={monthlyTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#292524' : '#e7e5e4'} />
              <XAxis dataKey="month" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip formatter={(v) => formatINR(v)} />
              <Bar dataKey="expense" fill={gradient?.c1} radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2">
        <h3 className="font-bold mb-2">Transactions Ledger</h3>
        {transactions.map((t) => (
          <div key={t.id} className="flex justify-between items-center text-sm py-2 border-b border-stone-100 dark:border-stone-800">
            <span>{t.note || t.category} <span className="text-xs text-stone-400">({t.date} • {t.paymentMode})</span></span>
            <div className="flex items-center gap-3">
              <span className={t.type === 'income' ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                {t.type === 'income' ? '+' : '-'}{formatINR(t.amount)}
              </span>
              <button onClick={async () => { await api.deleteTransaction(t.id); setTransactions(transactions.filter((x) => x.id !== t.id)); }} className="text-stone-400 hover:text-rose-600">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
