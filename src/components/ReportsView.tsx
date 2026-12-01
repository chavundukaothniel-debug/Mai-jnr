import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Lock } from 'lucide-react';
import {
  DayClosing,
  DayClosingSellerSummary,
  Expense,
  InventoryLog,
  Product,
  Sale,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import {
  exportToCSV,
  formatDateLabel,
  formatDateTime,
  formatMoney,
  getLocalDateKey,
  getMonthStartDateKey,
  getOffsetDateKey,
  getProductTotalStock,
  getWeekStartDateKey,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface ReportsViewProps {
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  inventoryLogs: InventoryLog[];
  dayClosings: DayClosing[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onSaveDayClosing: (closing: DayClosing) => Promise<void>;
}

type PeriodPreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export const ReportsView: React.FC<ReportsViewProps> = ({
  products,
  sales,
  expenses,
  inventoryLogs,
  dayClosings,
  settings,
  onSaveDayClosing,
  currentUser,
}) => {
  const [subTab, setSubTab] = useState<'profit' | 'eod'>('profit');

  // Period report state
  const [preset, setPreset] = useState<PeriodPreset>('today');
  const [customStart, setCustomStart] = useState(getMonthStartDateKey());
  const [customEnd, setCustomEnd] = useState(getLocalDateKey());

  // EOD state
  const [eodDate, setEodDate] = useState(getLocalDateKey());
  const [eodNotes, setEodNotes] = useState('');
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const dateRange = useMemo(() => {
    const today = getLocalDateKey();
    if (preset === 'today') return { start: today, end: today };
    if (preset === 'yesterday') {
      const y = getOffsetDateKey(-1);
      return { start: y, end: y };
    }
    if (preset === 'week') return { start: getWeekStartDateKey(), end: today };
    if (preset === 'month') return { start: getMonthStartDateKey(), end: today };
    return {
      start: customStart <= customEnd ? customStart : customEnd,
      end: customEnd >= customStart ? customEnd : customStart,
    };
  }, [preset, customStart, customEnd]);

  const periodData = useMemo(() => {
    const inRangeSales = sales.filter(
      (s) =>
        s.status === 'completed' &&
        s.dateKey >= dateRange.start &&
        s.dateKey <= dateRange.end
    );
    const inRangeExpenses = expenses.filter(
      (e) => e.dateKey >= dateRange.start && e.dateKey <= dateRange.end
    );

    const revenue = inRangeSales.reduce((sum, s) => sum + s.total, 0);
    const costOfGoods = inRangeSales.reduce((sum, s) => sum + s.totalCost, 0);
    const grossProfit = inRangeSales.reduce((sum, s) => sum + s.grossProfit, 0);
    const discounts = inRangeSales.reduce((sum, s) => sum + s.discountAmount, 0);
    const totalExpenses = inRangeExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const itemsSold = inRangeSales.reduce(
      (sum, s) => sum + s.items.reduce((a, i) => a + i.quantity, 0),
      0
    );

    const paymentMap: Record<string, number> = {};
    const productProfitMap = new Map<
      string,
      { name: string; qty: number; revenue: number; cost: number; profit: number }
    >();

    for (const s of inRangeSales) {
      paymentMap[s.paymentMethod] = (paymentMap[s.paymentMethod] ?? 0) + s.total;
      for (const item of s.items) {
        const prev = productProfitMap.get(item.productId);
        if (prev) {
          prev.qty += item.quantity;
          prev.revenue += item.lineTotal;
          prev.cost += item.lineCost;
          prev.profit += item.lineProfit;
        } else {
          productProfitMap.set(item.productId, {
            name: item.productName,
            qty: item.quantity,
            revenue: item.lineTotal,
            cost: item.lineCost,
            profit: item.lineProfit,
          });
        }
      }
    }

    return {
      salesList: inRangeSales,
      revenue,
      costOfGoods,
      grossProfit,
      discounts,
      totalExpenses,
      netProfit,
      itemsSold,
      paymentMap,
      productProfits: Array.from(productProfitMap.values()).sort((a, b) => b.profit - a.profit),
    };
  }, [sales, expenses, dateRange]);

  // End-of-Day calculations for selected eodDate
  const eodStats = useMemo(() => {
    const daySales = sales.filter((s) => s.dateKey === eodDate && s.status === 'completed');
    const dayLogs = inventoryLogs.filter((l) => l.dateKey === eodDate);

    const totalSales = daySales.reduce((sum, s) => sum + s.total, 0);
    const totalDiscounts = daySales.reduce((sum, s) => sum + s.discountAmount, 0);
    const itemsSoldCount = daySales.reduce(
      (sum, s) => sum + s.items.reduce((a, i) => a + i.quantity, 0),
      0
    );

    const paymentBreakdown: Record<string, number> = {};
    let cashReceived = 0;
    let mobileMoneyReceived = 0;
    let otherPaymentsReceived = 0;

    const sellerMap = new Map<string, DayClosingSellerSummary>();

    for (const sale of daySales) {
      paymentBreakdown[sale.paymentMethod] =
        (paymentBreakdown[sale.paymentMethod] ?? 0) + sale.total;

      const lower = sale.paymentMethod.toLowerCase();
      if (lower.includes('cash')) {
        cashReceived += sale.total;
      } else if (lower.includes('mobile') || lower.includes('mpesa') || lower.includes('eco')) {
        mobileMoneyReceived += sale.total;
      } else {
        otherPaymentsReceived += sale.total;
      }

      const saleItemsQty = sale.items.reduce((a, i) => a + i.quantity, 0);
      const existingSeller = sellerMap.get(sale.sellerId);
      if (existingSeller) {
        existingSeller.transactions += 1;
        existingSeller.itemsSold += saleItemsQty;
        existingSeller.total += sale.total;
      } else {
        sellerMap.set(sale.sellerId, {
          sellerId: sale.sellerId,
          sellerName: sale.sellerName,
          transactions: 1,
          itemsSold: saleItemsQty,
          total: sale.total,
        });
      }
    }

    const returnsCount = dayLogs
      .filter((l) => l.type === 'return')
      .reduce((sum, l) => sum + Math.abs(l.quantityChange), 0);

    const discrepancyLogs = dayLogs.filter(
      (l) => l.type === 'damaged' || l.type === 'missing' || l.type === 'adjustment'
    );
    const discrepancyCount = discrepancyLogs.reduce(
      (sum, l) => sum + Math.abs(l.quantityChange),
      0
    );

    const currentTotalStock = products.reduce(
      (sum, p) => sum + getProductTotalStock(p.variations),
      0
    );

    // Approximate opening stock for eodDate: if today, currentStock - net changes after eodDate; simpler & accurate:
    // Calculate net stock change across logs strictly AFTER eodDate to reconstruct stock at end of eodDate, then subtract eodDate net changes
    const netChangeAfterDate = inventoryLogs
      .filter((l) => l.dateKey > eodDate)
      .reduce((sum, l) => sum + l.quantityChange, 0);
    const remainingStockCount = Math.max(0, currentTotalStock - netChangeAfterDate);
    const netChangeOnDate = dayLogs.reduce((sum, l) => sum + l.quantityChange, 0);
    const openingStockCount = Math.max(0, remainingStockCount - netChangeOnDate);

    const existingClosing = dayClosings.find((c) => c.dateKey === eodDate);

    return {
      openingStockCount,
      itemsSoldCount,
      returnsCount,
      remainingStockCount,
      totalSales,
      totalDiscounts,
      cashReceived,
      mobileMoneyReceived,
      otherPaymentsReceived,
      paymentBreakdown,
      discrepancyCount,
      discrepancyLogs,
      sellersSummary: Array.from(sellerMap.values()),
      existingClosing,
    };
  }, [sales, inventoryLogs, products, dayClosings, eodDate]);

  const handleExportPeriodCSV = () => {
    exportToCSV(
      `sales-report-${dateRange.start}-to-${dateRange.end}.csv`,
      ['Product', 'Qty Sold', 'Total Revenue'],
      periodData.productProfits.map((p) => [
        p.name,
        p.qty,
        p.revenue.toFixed(2),
      ])
    );
  };

  const handleCloseDay = async () => {
    const closing: DayClosing = {
      id: `eod_${eodDate}`,
      dateKey: eodDate,
      openingStockCount: eodStats.openingStockCount,
      itemsSoldCount: eodStats.itemsSoldCount,
      returnsCount: eodStats.returnsCount,
      remainingStockCount: eodStats.remainingStockCount,
      totalSales: eodStats.totalSales,
      totalDiscounts: eodStats.totalDiscounts,
      cashReceived: eodStats.cashReceived,
      mobileMoneyReceived: eodStats.mobileMoneyReceived,
      otherPaymentsReceived: eodStats.otherPaymentsReceived,
      paymentBreakdown: eodStats.paymentBreakdown,
      discrepancyCount: eodStats.discrepancyCount,
      sellersSummary: eodStats.sellersSummary,
      notes: eodNotes.trim(),
      closedByUserId: currentUser.id,
      closedByUserName: currentUser.name,
      closedAt: new Date().toISOString(),
      status: 'closed',
    };
    await onSaveDayClosing(closing);
    setConfirmCloseOpen(false);
    setEodNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & End-of-Day Closing</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track sales revenue, discounts, shop expenses, and daily closings.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('profit')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'profit' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Sales & Expenses
          </button>
          <button
            type="button"
            onClick={() => setSubTab('eod')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              subTab === 'eod' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            End-of-Day Closing
          </button>
        </div>
      </div>

      {subTab === 'profit' ? (
        <>
          {/* Period Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'week', label: 'This Week' },
                  { id: 'month', label: 'This Month' },
                  { id: 'custom', label: 'Custom Dates' },
                ] as { id: PeriodPreset; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    preset === item.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {periodData.productProfits.length > 0 && (
              <button
                type="button"
                onClick={handleExportPeriodCSV}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Profit CSV</span>
              </button>
            )}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Start Date</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">End Date</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs"
                />
              </div>
            </div>
          )}

          {/* Revenue, Discounts, Expenses & Net */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Sales Revenue</div>
              <div className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatMoney(periodData.revenue, settings.currencySymbol)}
              </div>
              <div className="mt-1 text-xs text-slate-400">{periodData.itemsSold} items sold</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Discounts Given</div>
              <div className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-700">
                {formatMoney(periodData.discounts, settings.currencySymbol)}
              </div>
              <div className="mt-1 text-xs text-slate-400">Across {periodData.salesList.length} sales</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Shop Expenses</div>
              <div className="mt-2 text-xl font-bold font-mono tabular-nums text-amber-700">
                {formatMoney(periodData.totalExpenses, settings.currencySymbol)}
              </div>
              <div className="mt-1 text-xs text-slate-400">Rent, power, etc.</div>
            </div>

            <div className="rounded-2xl border border-slate-900 bg-slate-900 text-white p-4">
              <div className="text-xs font-medium text-slate-300">Net After Expenses</div>
              <div
                className={`mt-2 text-xl font-bold font-mono tabular-nums ${
                  periodData.revenue - periodData.totalExpenses >= 0 ? 'text-blue-400' : 'text-red-400'
                }`}
              >
                {formatMoney(periodData.revenue - periodData.totalExpenses, settings.currencySymbol)}
              </div>
              <div className="mt-1 text-xs text-slate-400">Revenue minus expenses</div>
            </div>
          </div>

          {/* Revenue Per Product Table */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Sales Per Product</h2>
            </div>
            {periodData.productProfits.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No completed sales in this period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-3 text-right">Qty Sold</th>
                      <th className="py-3 px-4 text-right">Total Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {periodData.productProfits.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">{row.qty}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-blue-600">
                          {formatMoney(row.revenue, settings.currencySymbol)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        /* END OF DAY CLOSING TAB */
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                End-of-Day Report · {formatDateLabel(eodDate)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {eodStats.existingClosing
                  ? `Closed by ${eodStats.existingClosing.closedByUserName} on ${formatDateTime(
                      eodStats.existingClosing.closedAt
                    )}`
                  : 'Open for review — verify stock and cash before closing.'}
              </p>
            </div>
            <input
              type="date"
              value={eodDate}
              onChange={(e) => setEodDate(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Opening Stock</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                {eodStats.openingStockCount} pcs
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Items Sold</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                {eodStats.itemsSoldCount} pcs
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Returns</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                {eodStats.returnsCount} pcs
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Remaining Stock</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-blue-700">
                {eodStats.remainingStockCount} pcs
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Financial Totals */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                Money & Discounts
              </h3>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Total Sales</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {formatMoney(eodStats.totalSales, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Cash Received</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatMoney(eodStats.cashReceived, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Mobile Money Received</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatMoney(eodStats.mobileMoneyReceived, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-600">Other Payment Methods</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatMoney(eodStats.otherPaymentsReceived, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-sm border-t border-slate-100 pt-2">
                <span className="text-slate-600">Total Discounts Given</span>
                <span className="font-mono tabular-nums font-medium text-amber-700">
                  {formatMoney(eodStats.totalDiscounts, settings.currencySymbol)}
                </span>
              </div>
            </div>

            {/* Sellers & Discrepancies */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                  Sellers on Duty
                </h3>
                {eodStats.sellersSummary.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No sales recorded on this day.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {eodStats.sellersSummary.map((s) => (
                      <div key={s.sellerId} className="flex justify-between text-sm">
                        <span className="text-slate-700">
                          {s.sellerName} ({s.transactions} sales · {s.itemsSold} pcs)
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatMoney(s.total, settings.currencySymbol)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                  Stock Discrepancies ({eodStats.discrepancyCount} pcs)
                </h3>
                {eodStats.discrepancyLogs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No damaged, missing, or adjusted stock events.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {eodStats.discrepancyLogs.map((l) => (
                      <div key={l.id} className="flex justify-between text-xs text-slate-600">
                        <span>
                          {l.productName} ({l.variationLabel}) — {l.type}: {l.reason}
                        </span>
                        <span className="font-mono font-semibold text-red-600">
                          {l.quantityChange > 0 ? `+${l.quantityChange}` : l.quantityChange}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Close Day Action */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            {eodStats.existingClosing ? (
              <div className="flex items-center gap-3 text-blue-700">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div className="text-sm">
                  <strong>Day Closed</strong> · Recorded by {eodStats.existingClosing.closedByUserName}
                  {eodStats.existingClosing.notes && (
                    <span className="text-slate-600"> · Note: {eodStats.existingClosing.notes}</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-xs font-medium text-slate-700">
                  Owner Closing Notes (Optional)
                </label>
                <input
                  type="text"
                  value={eodNotes}
                  onChange={(e) => setEodNotes(e.target.value)}
                  placeholder="e.g. Cash counted and verified in drawer"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setConfirmCloseOpen(true)}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>Review & Close Day Records</span>
                </button>
              </div>
            )}
          </div>

          {/* Past Closings */}
          {dayClosings.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Closed Days History</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {dayClosings.map((c) => (
                  <div key={c.id} className="px-5 py-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">{formatDateLabel(c.dateKey)}</div>
                      <div className="text-xs text-slate-500">
                        {c.itemsSoldCount} sold · Closed by {c.closedByUserName}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-bold text-blue-700">
                      {formatMoney(c.totalSales, settings.currencySymbol)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <ConfirmModal
            open={confirmCloseOpen}
            title="Close Day Records"
            message={`Confirm End-of-Day closing for ${formatDateLabel(eodDate)}? Total sales: ${formatMoney(
              eodStats.totalSales,
              settings.currencySymbol
            )}.`}
            confirmLabel="Confirm & Close Day"
            onCancel={() => setConfirmCloseOpen(false)}
            onConfirm={handleCloseDay}
          />
        </div>
      )}
    </div>
  );
};
