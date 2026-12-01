import React, { useState } from 'react';
import {
  BarChart3,
  Boxes,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Shirt,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AppSection, ShopSettings, StaffMember, UserPrivileges } from '../types/shop';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  requiredPrivilege?: keyof UserPrivileges;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pos', label: 'Sell Products', icon: ShoppingBag, requiredPrivilege: 'canSell' },
  { id: 'products', label: 'Products', icon: Shirt },
  { id: 'categories', label: 'Categories', icon: FolderKanban },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'daily-sales', label: 'Daily Sales', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3, requiredPrivilege: 'canViewReports' },
  { id: 'expenses', label: 'Expenses', icon: Wallet, requiredPrivilege: 'canManageExpenses' },
  { id: 'staff', label: 'Users & Access', icon: Users, requiredPrivilege: 'canManageStaff' },
  { id: 'settings', label: 'Settings', icon: Settings, requiredPrivilege: 'canManageSettings' },
];

export function hasSectionAccess(user: StaffMember, item: NavItem): boolean {
  if (user.role === 'admin') return true;
  if (!item.requiredPrivilege) return true;
  return Boolean(user.privileges[item.requiredPrivilege]);
}

interface LayoutProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  currentUser: StaffMember;
  settings: ShopSettings;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeSection,
  onNavigate,
  currentUser,
  settings,
  onLogout,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => hasSectionAccess(currentUser, item));
  const currentNav = visibleNavItems.find((n) => n.id === activeSection) ?? visibleNavItems[0];

  const handleNavClick = (item: NavItem) => {
    if (!hasSectionAccess(currentUser, item)) return;
    onNavigate(item.id);
    setMoreOpen(false);
  };

  // Up to 4 primary tabs on mobile bottom bar + More sheet
  const mobilePrimaryTabs: NavItem[] = [
    NAV_ITEMS[0], // Dashboard
    ...(hasSectionAccess(currentUser, NAV_ITEMS[1]) ? [NAV_ITEMS[1]] : []), // Sell
    NAV_ITEMS[2], // Products
    NAV_ITEMS[5], // Daily Sales
  ].slice(0, 4);

  const roleLabel =
    currentUser.role === 'admin'
      ? 'Admin'
      : currentUser.role === 'manager'
      ? 'Manager'
      : 'Seller';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Shirt className="w-4 h-4" />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-left font-bold text-base tracking-tight text-slate-900 truncate cursor-pointer"
          >
            {settings.shopName}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`w-full min-h-[42px] flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
            <div className="text-sm font-semibold text-slate-900 truncate">{currentUser.name}</div>
            <div className="text-xs text-slate-500">
              @{currentUser.username} · {roleLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Shirt className="w-4 h-4" />
            </div>
            <span className="lg:hidden text-base font-bold tracking-tight text-slate-900 truncate">
              {settings.shopName}
            </span>
            <span className="hidden lg:inline text-base font-semibold text-slate-900 whitespace-nowrap">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            {activeSection !== 'pos' && currentUser.privileges.canSell && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>New Sale</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-4 sm:p-5 lg:p-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe no-print"
      >
        <div
          className={`grid h-15 items-center ${
            mobilePrimaryTabs.length === 3 ? 'grid-cols-4' : 'grid-cols-5'
          }`}
        >
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {item.id === 'pos' ? 'Sell' : item.id === 'daily-sales' ? 'Sales' : item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              !mobilePrimaryTabs.some((t) => t.id === activeSection)
                ? 'text-blue-600'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Bottom Sheet (shows ONLY sections allowed for currentUser) */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="rounded-t-3xl bg-white border-t border-slate-200 p-5 pb-safe max-h-[85vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Menu</h3>
                <p className="text-xs text-slate-500">
                  {currentUser.name} (@{currentUser.username}) · {roleLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item)}
                    className={`min-h-[52px] flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onLogout();
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
