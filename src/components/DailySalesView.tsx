import React, { useMemo, useState } from 'react';
import { Calendar, Download, Ban } from 'lucide-react';
import { Sale, ShopSettings, StaffMember } from '../types/shop';
import {
  exportToCSV,
  formatDateLabel,
  formatMoney,
  formatTime,
  getLocalDateKey,
  getOffsetDateKey,
  getVariationLabel,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface DailySalesViewProps {
  sales: Sale[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onVoidSale: (saleId: string, reason: string) => Promise<void>;
}

export const DailySalesView: React.FC<DailySalesViewProps> = ({
  sales,
  settings,
  currentUser,
  onVoidSale,
}) => {
  const canViewAllSales =
    currentUser.role === 'admin' || currentUser.privileges.canViewAllSales;
  const canVoidSales =
    currentUser.role === 'admin' || currentUser.privileges.canVoidSales;
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateKey());
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const daySales = useMemo(() => {
    return sales.filter(
      (s) => s.dateKey === selectedDate && (canViewAllSales || s.sellerId === currentUser.id)
    );
  }, [sales, selectedDate, canViewAllSales, currentUser.id]);

  const completedSales = useMemo(
    () => daySales.filter((s) => s.status === 'completed'),
    [daySales]
  );

  const summary = useMemo(() => {
    let totalCollected = 0;
    let totalItems = 0;
    let totalDiscounts = 0;
    const paymentBreakdown: Record<string, number> = {};
    const productBreakdown = new Map<
      string,
      {
        productName: string;
        variationLabel: string;
        unitPrice: number;
        qty: number;
        revenue: number;
      }
    >();

    for (const sale of completedSales) {
      totalCollected += sale.total;
      totalDiscounts += sale.discountAmount;
      paymentBreakdown[sale.paymentMethod] =
        (paymentBreakdown[sale.paymentMethod] ?? 0) + sale.total;

      for (const item of sale.items) {
        totalItems += item.quantity;
        const vLabel = getVariationLabel(item.size, item.color);
        const key = `${item.productId}::${item.variationId}::${item.sellingPrice}`;
        const existing = productBreakdown.get(key);
        if (existing) {
          existing.qty += item.quantity;
          existing.revenue += item.lineTotal;
        } else {
          productBreakdown.set(key, {
            productName: item.productName,
            variationLabel: vLabel,
            unitPrice: item.sellingPrice,
            qty: item.quantity,
            revenue: item.lineTotal,
          });
        }
      }
    }

    return {
      totalCollected,
      txCount: completedSales.length,
      totalItems,
      totalDiscounts,
      paymentBreakdown,
      productsSold: Array.from(productBreakdown.values()).sort((a, b) => b.revenue - a.revenue),
    };
  }, [completedSales]);

  const handleExportDailyCSV = () => {
    exportToCSV(
      `daily-sales-${selectedDate}.csv`,
      ['Product', 'Size/Colour', 'Qty Sold', 'Selling Price', 'Total Revenue'],
      summary.productsSold.map((p) => [
        p.productName,
        p.variationLabel,
        p.qty,
        p.unitPrice.toFixed(2),
        p.revenue.toFixed(2),
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {canViewAllSales ? 'Daily Sales Report' : 'My Daily Sales'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatDateLabel(selectedDate)} · Exact items sold and money collected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(getLocalDateKey())}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
              selectedDate === getLocalDateKey()
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(getOffsetDateKey(-1))}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
              selectedDate === getOffsetDateKey(-1)
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            Yesterday
          </button>
          <label className="relative inline-flex items-center">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="min-h-[40px] rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs font-medium text-slate-800"
            />
          </label>
          {summary.productsSold.length > 0 && (
            <button
              type="button"
              onClick={handleExportDailyCSV}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Money Collected</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {formatMoney(summary.totalCollected, settings.currencySymbol)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Transactions</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.txCount}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Items Sold</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {summary.totalItems}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Discounts Given</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {formatMoney(summary.totalDiscounts, settings.currencySymbol)}
          </div>
        </div>
      </div>

      {/* Payment Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Payment Breakdown</h2>
        {Object.keys(summary.paymentBreakdown).length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No completed payments on this date.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Object.entries(summary.paymentBreakdown).map(([method, amount]) => (
              <div key={method} className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs text-slate-500">{method}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatMoney(amount, settings.currencySymbol)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Products Sold Individually */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Products Sold Individually ({summary.productsSold.length})
          </h2>
          <p className="text-xs text-slate-500">
            Exact item-by-item breakdown of what was sold and for how much.
          </p>
        </div>
        {summary.productsSold.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No items sold on {formatDateLabel(selectedDate)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Size / Colour</th>
                  <th className="py-3 px-3 text-right">Qty Sold</th>
                  <th className="py-3 px-3 text-right">Price / Item</th>
                  <th className="py-3 px-4 text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.productsSold.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{item.productName}</td>
                    <td className="py-3 px-3 text-slate-600">{item.variationLabel}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {item.qty}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatMoney(item.unitPrice, settings.currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-blue-700">
                      {formatMoney(item.revenue, settings.currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Transactions List */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Transactions ({daySales.length})
          </h2>
        </div>
        {daySales.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No transactions recorded.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {daySales.map((sale) => (
              <div
                key={sale.id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  sale.status === 'voided' ? 'bg-slate-50 opacity-65' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                    <span className="font-mono">{sale.receiptNumber}</span>
                    <span>·</span>
                    <span>{formatTime(sale.createdAt)}</span>
                    <span>·</span>
                    <span>{sale.paymentMethod}</span>
                    {sale.status === 'voided' && (
                      <span className="text-xs font-semibold text-red-600">
                        Voided ({sale.voidReason})
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600">
                    {sale.items
                      .map(
                        (i) =>
                          `${i.quantity}x ${i.productName} (${getVariationLabel(i.size, i.color)})`
                      )
                      .join(', ')}
                  </div>
                  <div className="text-xs text-slate-500">
                    Seller: {sale.sellerName}
                    {sale.discountAmount > 0 &&
                      ` · Discount: ${formatMoney(sale.discountAmount, settings.currencySymbol)}${
                        sale.discountReason ? ` (${sale.discountReason})` : ''
                      }`}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {formatMoney(sale.total, settings.currencySymbol)}
                  </div>
                  {canVoidSales && sale.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVoidTarget(sale);
                        setVoidReason('');
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Void</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(voidTarget)}
        title="Void Sale & Restore Stock"
        message={`Void receipt ${voidTarget?.receiptNumber ?? ''}? All sold quantities will be automatically returned to inventory.`}
        confirmLabel="Void Sale"
        destructive
        onCancel={() => setVoidTarget(null)}
        onConfirm={async () => {
          if (voidTarget) {
            await onVoidSale(voidTarget.id, voidReason.trim() || 'Voided by Owner');
            setVoidTarget(null);
          }
        }}
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Reason for voiding (recorded in audit log)
          </label>
          <input
            type="text"
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="e.g. Wrong item entered"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
        </div>
      </ConfirmModal>
    </div>
  );
};
