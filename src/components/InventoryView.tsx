import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  PackagePlus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  InventoryLog,
  InventoryLogType,
  Product,
  ProductVariation,
  Sale,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import {
  formatDateTime,
  formatMoney,
  getVariationLabel,
} from '../utils/format';

interface InventoryViewProps {
  products: Product[];
  sales: Sale[];
  inventoryLogs: InventoryLog[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onAdjustStock: (params: {
    productId: string;
    variationId: string;
    type: Exclude<InventoryLogType, 'initial' | 'sale' | 'void_restore'>;
    quantity: number;
    isSetExact?: boolean;
    reason: string;
  }) => Promise<void>;
}

interface VariationRow {
  product: Product;
  variation: ProductVariation;
  label: string;
  soldQty: number;
  status: 'out' | 'low' | 'ok';
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  sales,
  inventoryLogs,
  settings,
  currentUser,
  onAdjustStock,
}) => {
  const canAdjustStock =
    currentUser.role === 'admin' || currentUser.privileges.canAdjustStock;
  const canProcessReturns =
    currentUser.role === 'admin' || currentUser.privileges.canProcessReturns;
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [filterMode, setFilterMode] = useState<'all' | 'low'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [modalTarget, setModalTarget] = useState<VariationRow | null>(null);
  const [actionType, setActionType] = useState<
    'restock' | 'adjustment' | 'damaged' | 'missing' | 'return'
  >('restock');
  const [qtyInput, setQtyInput] = useState('1');
  const [adjustMode, setAdjustMode] = useState<'set' | 'delta'>('set');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Calculate total sold per variation from completed sales
  const soldByVariation = useMemo(() => {
    const map = new Map<string, number>();
    for (const sale of sales) {
      if (sale.status !== 'completed') continue;
      for (const item of sale.items) {
        const key = `${item.productId}::${item.variationId}`;
        map.set(key, (map.get(key) ?? 0) + item.quantity);
      }
    }
    return map;
  }, [sales]);

  const rows: VariationRow[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: VariationRow[] = [];
    for (const product of products) {
      const threshold = product.lowStockThreshold ?? settings.lowStockThreshold;
      for (const variation of product.variations) {
        const label = getVariationLabel(variation.size, variation.color);
        const soldQty = soldByVariation.get(`${product.id}::${variation.id}`) ?? 0;
        const status: 'out' | 'low' | 'ok' =
          variation.stock <= 0 ? 'out' : variation.stock <= threshold ? 'low' : 'ok';

        if (filterMode === 'low' && status === 'ok') continue;
        if (
          q &&
          !product.name.toLowerCase().includes(q) &&
          !product.sku.toLowerCase().includes(q) &&
          !label.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ product, variation, label, soldQty, status });
      }
    }
    return list;
  }, [products, soldByVariation, settings.lowStockThreshold, filterMode, searchQuery]);

  const lowCount = useMemo(
    () =>
      products.reduce((count, p) => {
        const t = p.lowStockThreshold ?? settings.lowStockThreshold;
        return count + p.variations.filter((v) => v.stock <= t).length;
      }, 0),
    [products, settings.lowStockThreshold]
  );

  const openActionModal = (
    row: VariationRow,
    defaultType: 'restock' | 'adjustment' | 'damaged' | 'missing' | 'return'
  ) => {
    setModalTarget(row);
    setActionType(defaultType);
    setQtyInput(defaultType === 'adjustment' ? String(row.variation.stock) : '1');
    setAdjustMode('set');
    setReason('');
    setError('');
  };

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget) return;
    const num = parseInt(qtyInput, 10);
    if (Number.isNaN(num) || (actionType !== 'adjustment' && num <= 0) || (actionType === 'adjustment' && adjustMode === 'set' && num < 0)) {
      setError('Enter a valid quantity.');
      return;
    }
    if (!reason.trim()) {
      setError('Please enter a short reason for this stock record.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onAdjustStock({
        productId: modalTarget.product.id,
        variationId: modalTarget.variation.id,
        type: actionType,
        quantity: num,
        isSetExact: actionType === 'adjustment' && adjustMode === 'set',
        reason: reason.trim(),
      });
      setModalTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Inventory Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Every restock, sale, return, and stock change is permanently logged.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'stock' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Stock Levels
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({inventoryLogs.length})</span>
          </button>
        </div>
      </div>

      {tab === 'stock' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stock by product, size, or colour..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm"
              />
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterMode === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600'
                }`}
              >
                All Items
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('low')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  filterMode === 'low' ? 'bg-amber-600 text-white' : 'text-slate-600'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Low / Out ({lowCount})</span>
              </button>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No matching inventory items.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Product & Variation</th>
                      <th className="py-3 px-3 text-right">Price</th>
                      <th className="py-3 px-3 text-right">Initial</th>
                      <th className="py-3 px-3 text-right">Sold</th>
                      <th className="py-3 px-3 text-right">Remaining</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rows.map((row) => (
                      <tr key={`${row.product.id}-${row.variation.id}`} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{row.product.name}</div>
                          <div className="text-xs text-slate-500">
                            {row.label} · <span className="font-mono">{row.variation.sku || row.product.sku}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatMoney(row.product.sellingPrice, settings.currencySymbol)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                          {row.variation.initialStock}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                          {row.soldQty}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {row.variation.stock}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                          {row.status === 'out' ? (
                            <span className="text-red-600">Out of Stock</span>
                          ) : row.status === 'low' ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-blue-600">In Stock</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canAdjustStock && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openActionModal(row, 'restock')}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-blue-600 hover:bg-blue-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <PackagePlus className="w-3.5 h-3.5" />
                                  <span>Restock</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openActionModal(row, 'adjustment')}
                                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                  <span>Adjust</span>
                                </button>
                              </>
                            )}
                            {canProcessReturns && (
                              <button
                                type="button"
                                onClick={() => openActionModal(row, 'return')}
                                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Return</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {inventoryLogs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No inventory movements recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {inventoryLogs.slice(0, 150).map((log) => (
                <div
                  key={log.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {log.productName}{' '}
                      <span className="font-normal text-slate-500">({log.variationLabel})</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatDateTime(log.createdAt)} · {log.type.replace('_', ' ')} · By{' '}
                      {log.userName} · {log.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                    <span
                      className={`font-bold ${
                        log.quantityChange > 0
                          ? 'text-blue-600'
                          : log.quantityChange < 0
                          ? 'text-red-600'
                          : 'text-slate-600'
                      }`}
                    >
                      {log.quantityChange > 0 ? `+${log.quantityChange}` : log.quantityChange}
                    </span>
                    <span className="text-slate-500">
                      {log.previousStock} → <strong className="text-slate-900">{log.newStock}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stock Action Modal */}
      {modalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Update Stock: {modalTarget.product.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalTarget.label} · Current stock:{' '}
                  <strong className="font-mono">{modalTarget.variation.stock}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAction} className="mt-4 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Action Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ...(canAdjustStock
                      ? [
                          { id: 'restock', label: 'Add New Stock' },
                          { id: 'adjustment', label: 'Count Adjustment' },
                          { id: 'damaged', label: 'Damaged Stock' },
                          { id: 'missing', label: 'Missing Stock' },
                        ]
                      : []),
                    ...(canProcessReturns ? [{ id: 'return', label: 'Customer Return' }] : []),
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setActionType(
                          opt.id as 'restock' | 'adjustment' | 'damaged' | 'missing' | 'return'
                        )
                      }
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                        actionType === opt.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {actionType === 'adjustment' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustMode('set')}
                    className={`flex-1 min-h-[38px] rounded-lg border text-xs font-medium cursor-pointer ${
                      adjustMode === 'set'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Set Exact Count
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode('delta')}
                    className={`flex-1 min-h-[38px] rounded-lg border text-xs font-medium cursor-pointer ${
                      adjustMode === 'delta'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Add / Subtract (+/-)
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {actionType === 'adjustment' && adjustMode === 'set'
                    ? 'New Exact Stock Quantity'
                    : actionType === 'damaged' || actionType === 'missing'
                    ? 'Quantity Lost / Damaged'
                    : 'Quantity'}
                </label>
                <input
                  type="number"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason / Note *
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. New supplier delivery, Size exchange return"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalTarget(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Record Stock Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
