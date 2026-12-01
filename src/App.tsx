import { useCallback, useEffect, useState } from 'react';
import { CategoriesView } from './components/CategoriesView';
import { DailySalesView } from './components/DailySalesView';
import { DashboardView } from './components/DashboardView';
import { ExpensesView } from './components/ExpensesView';
import { InventoryView } from './components/InventoryView';
import { hasSectionAccess, Layout, NAV_ITEMS } from './components/Layout';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { POSView } from './components/POSView';
import { ProductsView } from './components/ProductsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { StaffView } from './components/StaffView';
import { shopDb, ShopSnapshot } from './db/indexedDb';
import {
  AppBackupPayload,
  AppSection,
  CartItem,
  Category,
  DayClosing,
  Expense,
  HeldCart,
  InventoryLogType,
  Product,
  ShopSettings,
  StaffMember,
} from './types/shop';

export default function App() {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string>('');
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  // Always start logged out so opening the app lands on the login page
  const [activeUserId, setActiveUserId] = useState<string>('');

  const reloadAll = useCallback(async () => {
    try {
      const data = await shopDb.initAndLoadAll();
      setSnapshot(data);
      setLoadError('');
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to open offline shop database.'
      );
    }
  }, []);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center">
          <h1 className="text-lg font-bold text-slate-900">Storage Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={reloadAll}
            className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-sm font-semibold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Loading Mai Jnr Shop...</div>
      </div>
    );
  }

  const activeStaffList = snapshot.staff.filter((s) => s.active);
  const currentUser = activeStaffList.find((s) => s.id === activeUserId) ?? null;

  const handleSelectUser = (user: StaffMember) => {
    setActiveUserId(user.id);
    const navDef = NAV_ITEMS.find((n) => n.id === activeSection);
    if (navDef && !hasSectionAccess(user, navDef)) {
      setActiveSection('dashboard');
    } else {
      setActiveSection(user.privileges.canSell && user.role === 'seller' ? 'pos' : 'dashboard');
    }
  };

  const handleLogout = () => {
    setActiveUserId('');
    setActiveSection('dashboard');
  };

  if (!currentUser) {
    return (
      <>
        <LoginView
          settings={snapshot.settings}
          staff={snapshot.staff}
          onLogin={handleSelectUser}
        />
        <OfflineIndicator />
      </>
    );
  }

  const handleCompleteSale = async (params: {
    cart: CartItem[];
    discountType: 'fixed' | 'percent';
    discountValue: number;
    discountReason?: string;
    paymentMethod: string;
    amountTendered?: number;
    customerName?: string;
  }) => {
    const sale = await shopDb.completeSaleTransaction({
      ...params,
      seller: currentUser,
    });
    await reloadAll();
    return sale;
  };

  const handleHoldCart = async (cart: HeldCart) => {
    await shopDb.saveHeldCart(cart);
    await reloadAll();
  };

  const handleDeleteHeldCart = async (id: string) => {
    await shopDb.deleteHeldCart(id);
    await reloadAll();
  };

  const handleSaveProduct = async (product: Product, isNew: boolean) => {
    await shopDb.saveProduct(product, isNew, currentUser);
    await reloadAll();
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    await shopDb.deleteProduct(id, name, currentUser);
    await reloadAll();
  };

  const handleSeedStarter = async () => {
    await shopDb.seedStarterClothingCatalog(snapshot.categories, currentUser);
    await reloadAll();
  };

  const handleSaveCategory = async (category: Category) => {
    await shopDb.saveCategory(category, currentUser);
    await reloadAll();
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    await shopDb.deleteCategory(id, name, currentUser);
    await reloadAll();
  };

  const handleAdjustStock = async (params: {
    productId: string;
    variationId: string;
    type: Exclude<InventoryLogType, 'initial' | 'sale' | 'void_restore'>;
    quantity: number;
    isSetExact?: boolean;
    reason: string;
  }) => {
    await shopDb.adjustStockTransaction({
      ...params,
      user: currentUser,
    });
    await reloadAll();
  };

  const handleVoidSale = async (saleId: string, reason: string) => {
    await shopDb.voidSaleTransaction(saleId, reason, currentUser);
    await reloadAll();
  };

  const handleSaveDayClosing = async (closing: DayClosing) => {
    await shopDb.saveDayClosing(closing, currentUser);
    await reloadAll();
  };

  const handleSaveExpense = async (expense: Expense) => {
    await shopDb.saveExpense(expense, currentUser);
    await reloadAll();
  };

  const handleDeleteExpense = async (id: string, label: string) => {
    await shopDb.deleteExpense(id, label, currentUser);
    await reloadAll();
  };

  const handleSaveStaff = async (member: StaffMember) => {
    await shopDb.saveStaffMember(member, currentUser);
    await reloadAll();
  };

  const handleSaveSettings = async (settings: ShopSettings) => {
    await shopDb.saveSettings(settings, currentUser);
    await reloadAll();
  };

  const handleRestoreBackup = async (payload: AppBackupPayload) => {
    await shopDb.restoreFullBackup(payload);
    await reloadAll();
  };

  const isAdmin = currentUser.role === 'admin';
  const canSell = isAdmin || currentUser.privileges.canSell;
  const canViewReports = isAdmin || currentUser.privileges.canViewReports;
  const canManageExpenses = isAdmin || currentUser.privileges.canManageExpenses;
  const canManageStaff = isAdmin || currentUser.privileges.canManageStaff;
  const canManageSettings = isAdmin || currentUser.privileges.canManageSettings;

  return (
    <>
      <Layout
        activeSection={activeSection}
        onNavigate={setActiveSection}
        currentUser={currentUser}
        settings={snapshot.settings}
        onLogout={handleLogout}
      >
        {activeSection === 'dashboard' && (
          <DashboardView
            products={snapshot.products}
            categories={snapshot.categories}
            sales={snapshot.sales}
            settings={snapshot.settings}
            currentUser={currentUser}
            onNavigate={setActiveSection}
            onSeedStarter={handleSeedStarter}
          />
        )}

        {activeSection === 'pos' && canSell && (
          <POSView
            products={snapshot.products}
            categories={snapshot.categories}
            heldCarts={snapshot.heldCarts}
            settings={snapshot.settings}
            currentUser={currentUser}
            onCompleteSale={handleCompleteSale}
            onHoldCart={handleHoldCart}
            onDeleteHeldCart={handleDeleteHeldCart}
          />
        )}

        {activeSection === 'products' && (
          <ProductsView
            products={snapshot.products}
            categories={snapshot.categories}
            settings={snapshot.settings}
            currentUser={currentUser}
            onSaveProduct={handleSaveProduct}
            onDeleteProduct={handleDeleteProduct}
            onSeedStarter={handleSeedStarter}
          />
        )}

        {activeSection === 'categories' && (
          <CategoriesView
            categories={snapshot.categories}
            products={snapshot.products}
            currentUser={currentUser}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        )}

        {activeSection === 'inventory' && (
          <InventoryView
            products={snapshot.products}
            sales={snapshot.sales}
            inventoryLogs={snapshot.inventoryLogs}
            settings={snapshot.settings}
            currentUser={currentUser}
            onAdjustStock={handleAdjustStock}
          />
        )}

        {activeSection === 'daily-sales' && (
          <DailySalesView
            sales={snapshot.sales}
            settings={snapshot.settings}
            currentUser={currentUser}
            onVoidSale={handleVoidSale}
          />
        )}

        {activeSection === 'reports' && canViewReports && (
          <ReportsView
            products={snapshot.products}
            sales={snapshot.sales}
            expenses={snapshot.expenses}
            inventoryLogs={snapshot.inventoryLogs}
            dayClosings={snapshot.dayClosings}
            settings={snapshot.settings}
            currentUser={currentUser}
            onSaveDayClosing={handleSaveDayClosing}
          />
        )}

        {activeSection === 'expenses' && canManageExpenses && (
          <ExpensesView
            expenses={snapshot.expenses}
            settings={snapshot.settings}
            currentUser={currentUser}
            onSaveExpense={handleSaveExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeSection === 'staff' && canManageStaff && (
          <StaffView
            staff={snapshot.staff}
            auditLogs={snapshot.auditLogs}
            currentUser={currentUser}
            onSaveStaff={handleSaveStaff}
            onLogout={handleLogout}
          />
        )}

        {activeSection === 'settings' && canManageSettings && (
          <SettingsView
            settings={snapshot.settings}
            products={snapshot.products}
            sales={snapshot.sales}
            expenses={snapshot.expenses}
            onSaveSettings={handleSaveSettings}
            onExportFullBackup={() => shopDb.exportFullBackup()}
            onRestoreBackup={handleRestoreBackup}
          />
        )}
      </Layout>

      <OfflineIndicator />
    </>
  );
}
