import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2, Wallet } from 'lucide-react';
import { Expense, ShopSettings, StaffMember } from '../types/shop';
import {
  exportToCSV,
  formatDateLabel,
  formatMoney,
  generateId,
  getLocalDateKey,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface ExpensesViewProps {
  expenses: Expense[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onSaveExpense: (expense: Expense) => Promise<void>;
  onDeleteExpense: (id: string, label: string) => Promise<void>;
}

const EXPENSE_CATEGORIES = [
  'Rent',
  'Transport',
  'Electricity',
  'Staff Wages',
  'Packaging & Bags',
  'Stock Restock',
  'Repairs & Maintenance',
  'Other',
];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  settings,
  currentUser,
  onSaveExpense,
  onDeleteExpense,
}) => {
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dateKey, setDateKey] = useState(getLocalDateKey());
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (Number.isNaN(num) || num <= 0) {
      setError('Enter a valid expense amount.');
      return;
    }
    if (!description.trim()) {
      setError('Enter a short description.');
      return;
    }
    setError('');
    await onSaveExpense({
      id: generateId('exp'),
      category,
      description: description.trim(),
      amount: Math.round(num * 100) / 100,
      dateKey,
      userId: currentUser.id,
      userName: currentUser.name,
      createdAt: new Date().toISOString(),
    });
    setDescription('');
    setAmount('');
  };

  const totalAll = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const handleExportCSV = () => {
    exportToCSV(
      `shop-expenses-${getLocalDateKey()}.csv`,
      ['Date', 'Category', 'Description', 'Amount', 'Recorded By'],
      expenses.map((e) => [
        e.dateKey,
        e.category,
        e.description,
        e.amount.toFixed(2),
        e.userName,
      ])
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Shop Expenses</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Record rent, transport, electricity, and other shop costs.
          </p>
        </div>
        {expenses.length > 0 && (
          <button
            type="button"
            onClick={handleExportCSV}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* Add Expense Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Record New Expense</h2>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Amount ({settings.currencySymbol})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
            <input
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Monthly shop rent"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Save Expense</span>
          </button>
        </div>
      </form>

      {/* Expenses List */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Recorded Expenses ({expenses.length})
          </h2>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
            Total: {formatMoney(totalAll, settings.currencySymbol)}
          </div>
        </div>
        {expenses.length === 0 ? (
          <div className="p-10 text-center">
            <Wallet className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm text-slate-500">No expenses recorded yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {exp.description}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {exp.category} · {formatDateLabel(exp.dateKey)} · By {exp.userName}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold font-mono tabular-nums text-amber-800">
                    {formatMoney(exp.amount, settings.currencySymbol)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(exp)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    aria-label="Delete expense"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Expense"
        message={`Delete "${deleteTarget?.description ?? ''}" (${formatMoney(
          deleteTarget?.amount ?? 0,
          settings.currencySymbol
        )})?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteExpense(deleteTarget.id, deleteTarget.description);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
