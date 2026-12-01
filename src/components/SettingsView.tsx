import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppBackupPayload,
  Expense,
  Product,
  Sale,
  ShopSettings,
} from '../types/shop';
import {
  downloadJSON,
  exportToCSV,
  getLocalDateKey,
  getProductTotalStock,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: ShopSettings;
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  onSaveSettings: (settings: ShopSettings) => Promise<void>;
  onExportFullBackup: () => Promise<AppBackupPayload>;
  onRestoreBackup: (payload: AppBackupPayload) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  products,
  sales,
  expenses,
  onSaveSettings,
  onExportFullBackup,
  onRestoreBackup,
}) => {
  const [shopName, setShopName] = useState(settings.shopName);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [lowStockThreshold, setLowStockThreshold] = useState(String(settings.lowStockThreshold));
  const [allowSellerDiscounts, setAllowSellerDiscounts] = useState(settings.allowSellerDiscounts);
  const [maxSellerDiscountPercent, setMaxSellerDiscountPercent] = useState(
    String(settings.maxSellerDiscountPercent)
  );
  const [paymentMethods, setPaymentMethods] = useState<string[]>(settings.paymentMethods);
  const [newMethod, setNewMethod] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<AppBackupPayload | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    setErrorNotice('');
    await onSaveSettings({
      ...settings,
      shopName: shopName.trim() || 'Mai Jnr Shop',
      currencySymbol: currencySymbol.trim() || '$',
      lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || 3),
      allowSellerDiscounts,
      maxSellerDiscountPercent: Math.min(
        100,
        Math.max(0, parseFloat(maxSellerDiscountPercent) || 0)
      ),
      paymentMethods: paymentMethods.length > 0 ? paymentMethods : ['Cash', 'Mobile Money'],
    });
    setSavedNotice('Settings saved.');
  };

  const handleAddPaymentMethod = () => {
    const trimmed = newMethod.trim();
    if (!trimmed) return;
    if (paymentMethods.some((m) => m.toLowerCase() === trimmed.toLowerCase())) return;
    setPaymentMethods((prev) => [...prev, trimmed]);
    setNewMethod('');
  };

  const handleRemovePaymentMethod = (method: string) => {
    if (paymentMethods.length <= 1) return;
    setPaymentMethods((prev) => prev.filter((m) => m !== method));
  };

  const handleExportProductsCSV = () => {
    exportToCSV(
      `products-${getLocalDateKey()}.csv`,
      ['Product Name', 'SKU', 'Price', 'Total Stock', 'Variations'],
      products.map((p) => [
        p.name,
        p.sku,
        p.sellingPrice.toFixed(2),
        getProductTotalStock(p.variations),
        p.variations.map((v) => `${v.size}/${v.color}: ${v.stock}`).join(' | '),
      ])
    );
  };

  const handleExportSalesCSV = () => {
    exportToCSV(
      `all-sales-${getLocalDateKey()}.csv`,
      ['Receipt', 'Date', 'Seller', 'Payment Method', 'Subtotal', 'Discount', 'Total', 'Status'],
      sales.map((s) => [
        s.receiptNumber,
        s.dateKey,
        s.sellerName,
        s.paymentMethod,
        s.subtotal.toFixed(2),
        s.discountAmount.toFixed(2),
        s.total.toFixed(2),
        s.status,
      ])
    );
  };

  const handleExportExpensesCSV = () => {
    exportToCSV(
      `expenses-${getLocalDateKey()}.csv`,
      ['Date', 'Category', 'Description', 'Amount', 'Recorded By'],
      expenses.map((e) => [e.dateKey, e.category, e.description, e.amount.toFixed(2), e.userName])
    );
  };

  const handleDownloadBackup = async () => {
    const payload = await onExportFullBackup();
    downloadJSON(`clothing-shop-backup-${getLocalDateKey()}.json`, payload);
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppBackupPayload;
        if (!parsed.settings || !Array.isArray(parsed.categories)) {
          setErrorNotice('Selected file is not a valid shop backup.');
          return;
        }
        setPendingRestore(parsed);
        setErrorNotice('');
      } catch {
        setErrorNotice('Could not parse backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Shop Settings & Backup</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure your shop details, payment options, CSV exports, and offline backups.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {savedNotice && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {errorNotice}
        </div>
      )}

      {/* General Shop Settings */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5"
      >
        <h2 className="text-base font-semibold text-slate-900">Shop Configuration</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Currency Symbol
            </label>
            <input
              type="text"
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              placeholder="$ or KSh or ₦"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Low-Stock Alert Qty
            </label>
            <input
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Max Seller Discount (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              disabled={!allowSellerDiscounts}
              value={maxSellerDiscountPercent}
              onChange={(e) => setMaxSellerDiscountPercent(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums disabled:opacity-50"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={allowSellerDiscounts}
            onChange={(e) => setAllowSellerDiscounts(e.target.checked)}
            className="w-4 h-4 rounded accent-blue-600"
          />
          <span>Allow sellers to apply discounts during checkout</span>
        </label>

        {/* Payment Methods */}
        <div className="border-t border-slate-200 pt-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Payment Methods</h3>
          <div className="flex flex-wrap gap-2">
            {paymentMethods.map((method) => (
              <div
                key={method}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
              >
                <span>{method}</span>
                {paymentMethods.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemovePaymentMethod(method)}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label={`Remove ${method}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newMethod}
              onChange={(e) => setNewMethod(e.target.value)}
              placeholder="Add payment method (e.g. EcoCash, M-Pesa)"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
            <button
              type="button"
              onClick={handleAddPaymentMethod}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </form>

      {/* CSV & Excel Exports */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Export to CSV / Excel</h2>
          <p className="text-xs text-slate-500">
            Download spreadsheet-ready files for Excel or Google Sheets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportProductsCSV}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Products ({products.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExportSalesCSV}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Sales ({sales.length})</span>
          </button>
          <button
            type="button"
            onClick={handleExportExpensesCSV}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export Expenses ({expenses.length})</span>
          </button>
        </div>
      </section>

      {/* Full Backup & Restore */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Full Shop Backup & Restore</h2>
          <p className="text-xs text-slate-500">
            Save a complete copy of all products, sales, stock logs, staff, and settings, or restore onto a new phone.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
          >
            <DatabaseBackup className="w-4 h-4" />
            <span>Download Full Backup (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restore From Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleBackupFileSelected}
            className="hidden"
          />
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingRestore)}
        title="Restore Shop Backup"
        message={`Restoring this backup from ${
          pendingRestore?.exportedAt ? pendingRestore.exportedAt.slice(0, 10) : 'file'
        } will replace all current data on this device. Continue?`}
        confirmLabel="Restore Data"
        destructive
        onCancel={() => setPendingRestore(null)}
        onConfirm={async () => {
          if (pendingRestore) {
            await onRestoreBackup(pendingRestore);
            setPendingRestore(null);
            setSavedNotice('Backup restored successfully.');
          }
        }}
      />
    </div>
  );
};
