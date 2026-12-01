import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  Plus,
  Receipt,
  ShoppingBag,
} from 'lucide-react';
import {
  AppSection,
  Category,
  Product,
  Sale,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import {
  formatMoney,
  formatTime,
  getLocalDateKey,
  getOffsetDateKey,
  getProductTotalStock,
  getVariationLabel,
} from '../utils/format';

interface DashboardViewProps {
  products: Product[];
  categories: Category[];
  sales: Sale[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onNavigate: (section: AppSection) => void;
  onSeedStarter: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  products,
  categories,
  sales,
  settings,
  currentUser,
  onNavigate,
  onSeedStarter,
}) => {
  const canViewAllSales =
    currentUser.role === 'admin' || currentUser.privileges.canViewAllSales;
  const canManageProducts =
    currentUser.role === 'admin' || currentUser.privileges.canManageProducts;
  const canViewReports =
    currentUser.role === 'admin' || currentUser.privileges.canViewReports;
  const canManageExpenses =
    currentUser.role === 'admin' || currentUser.privileges.canManageExpenses;

  const todayKey = getLocalDateKey();

  const visibleCompletedSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          s.status === 'completed' &&
          (canViewAllSales || s.sellerId === currentUser.id)
      ),
    [sales, canViewAllSales, currentUser.id]
  );

  const todaySales = visibleCompletedSales.filter((s) => s.dateKey === todayKey);

  const totalRevenueToday = todaySales.reduce((sum, s) => sum + s.total, 0);
  const totalItemsToday = todaySales.reduce(
    (sum, s) => sum + s.items.reduce((acc, i) => acc + i.quantity, 0),
    0
  );

  // 7-day sales bar trend
  const weeklyBars = useMemo(() => {
    const days = [];
    for (let offset = -6; offset <= 0; offset++) {
      const dk = getOffsetDateKey(offset);
      const dt = new Date();
      dt.setDate(dt.getDate() + offset);
      const label = dt.toLocaleDateString([], { weekday: 'short' });
      const total = visibleCompletedSales
        .filter((s) => s.dateKey === dk)
        .reduce((sum, s) => sum + s.total, 0);
      days.push({ dk, label, total, isToday: offset === 0 });
    }
    const maxVal = Math.max(1, ...days.map((d) => d.total));
    return days.map((d) => ({
      ...d,
      pct: Math.round((d.total / maxVal) * 100),
    }));
  }, [visibleCompletedSales]);

  // Payment breakdown today
  const todayPayments = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of todaySales) {
      map[s.paymentMethod] = (map[s.paymentMethod] ?? 0) + s.total;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [todaySales]);

  const lowStockItems = products.flatMap((p) => {
    const threshold = p.lowStockThreshold ?? settings.lowStockThreshold;
    return p.variations
      .filter((v) => v.stock <= threshold)
      .map((v) => ({
        productId: p.id,
        productName: p.name,
        variationLabel: getVariationLabel(v.size, v.color),
        stock: v.stock,
      }));
  });

  const totalUnitsInShop = products.reduce(
    (sum, p) => sum + getProductTotalStock(p.variations),
    0
  );

  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? 'Uncategorized';

  return (
    <div className="space-y-6">
      {/* First-Run Empty Catalog Banner */}
      {products.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Welcome to {settings.shopName}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Add your clothing stock to begin selling, or load 5 starter items to explore the POS right away.
            </p>
          </div>
          {canManageProducts && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
              <button
                type="button"
                onClick={onSeedStarter}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <span>Load Starter Items</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hero POS Action Card + KPI Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-2xl bg-slate-900 text-white p-6 flex flex-col justify-between shadow-xs">
          <div>
            <p className="text-xs font-medium text-slate-400">
              {currentUser.name} · {currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">{settings.shopName}</h1>
            <p className="mt-1 text-sm text-slate-300">
              {products.length} products · {totalUnitsInShop} pieces in stock
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {currentUser.privileges.canSell && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Sell Products</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('daily-sales')}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              <span>Daily Sales</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">
              {canViewAllSales ? "Today's Sales" : 'My Sales Today'}
            </span>
            <div className="mt-3 text-xl sm:text-2xl font-bold font-mono tabular-nums text-blue-700">
              {formatMoney(totalRevenueToday, settings.currencySymbol)}
            </div>
            <span className="mt-1 text-xs text-slate-400">Collected today</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Transactions</span>
            <div className="mt-3 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              {todaySales.length}
            </div>
            <span className="mt-1 text-xs text-slate-400">Completed receipts</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Items Sold</span>
            <div className="mt-3 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              {totalItemsToday}
            </div>
            <span className="mt-1 text-xs text-slate-400">Pieces sold today</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500">Low Stock</span>
            <div className="mt-3 text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-700">
              {lowStockItems.length}
            </div>
            <span className="mt-1 text-xs text-slate-400">Need restock</span>
          </div>
        </div>
      </div>

      {/* 7-Day Trend & Today's Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Last 7 Days Sales</h2>
              <p className="text-xs text-slate-500">Daily sales trend</p>
            </div>
            {canViewReports && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Full Report
              </button>
            )}
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
            {weeklyBars.map((bar) => (
              <div key={bar.dk} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-mono tabular-nums text-slate-500 truncate max-w-full">
                  {bar.total > 0 ? formatMoney(bar.total, settings.currencySymbol) : '—'}
                </span>
                <div className="w-full max-w-[36px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      bar.isToday ? 'bg-blue-600' : 'bg-slate-200'
                    }`}
                    style={{ height: `${Math.max(bar.total > 0 ? 12 : 4, bar.pct)}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-medium ${
                    bar.isToday ? 'text-blue-700 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Today&apos;s Payment Mix</h2>
            <p className="text-xs text-slate-500">Collected by payment method</p>
            {todayPayments.length === 0 ? (
              <p className="mt-6 text-xs text-slate-400">No payments collected today yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {todayPayments.map(([method, amt]) => {
                  const pct =
                    totalRevenueToday > 0 ? Math.round((amt / totalRevenueToday) * 100) : 0;
                  return (
                    <div key={method}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{method}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatMoney(amt, settings.currencySymbol)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Quick Operational Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="min-h-[56px] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50 shadow-xs transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">Products</div>
            <div className="text-xs text-slate-500">{products.length} items</div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="min-h-[56px] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50 shadow-xs transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">Inventory</div>
            <div className="text-xs text-slate-500">Stock & returns</div>
          </div>
          <Boxes className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate(canViewReports ? 'reports' : 'daily-sales')}
          className="min-h-[56px] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50 shadow-xs transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {canViewReports ? 'Close Day (EOD)' : 'My Sales'}
            </div>
            <div className="text-xs text-slate-500">
              {canViewReports ? 'End-of-day report' : 'View shift total'}
            </div>
          </div>
          <BarChart3 className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate(canManageExpenses ? 'expenses' : 'categories')}
          className="min-h-[56px] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50 shadow-xs transition-colors flex items-center justify-between cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {canManageExpenses ? 'Expenses' : 'Categories'}
            </div>
            <div className="text-xs text-slate-500">
              {canManageExpenses ? 'Shop costs' : `${categories.length} groups`}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* Two-Column Activity & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {canViewAllSales ? "Today's Recent Sales" : 'My Recent Sales Today'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('daily-sales')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              View All
            </button>
          </div>
          {todaySales.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-500">No sales recorded today yet.</p>
              {currentUser.privileges.canSell && (
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="mt-3 min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Make First Sale
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {todaySales.slice(0, 6).map((sale) => (
                <div
                  key={sale.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {sale.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatTime(sale.createdAt)} · {sale.paymentMethod} · {sale.sellerName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                      {formatMoney(sale.total, settings.currencySymbol)}
                    </div>
                    {sale.discountAmount > 0 && (
                      <div className="text-xs text-amber-700">
                        -{formatMoney(sale.discountAmount, settings.currencySymbol)} disc.
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="text-base font-semibold text-slate-900">Low Stock Alerts</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Manage Stock
            </button>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-500">
                {products.length === 0
                  ? 'Add products to track stock levels automatically.'
                  : 'All clothing variations are stocked above your alert threshold.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockItems.slice(0, 6).map((item, idx) => (
                <div
                  key={`${item.productId}-${item.variationLabel}-${idx}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {item.productName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.variationLabel} ·{' '}
                      {categoryName(
                        products.find((p) => p.id === item.productId)?.categoryId ?? ''
                      )}
                    </div>
                  </div>
                  <div
                    className={`text-xs font-semibold font-mono tabular-nums shrink-0 ${
                      item.stock === 0 ? 'text-red-600' : 'text-amber-700'
                    }`}
                  >
                    {item.stock === 0 ? 'Out of stock (0)' : `${item.stock} left`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
