export type UserRole = 'admin' | 'manager' | 'seller';

export interface UserPrivileges {
  canSell: boolean;
  canManageProducts: boolean;
  canAdjustStock: boolean;
  canProcessReturns: boolean;
  canGiveDiscounts: boolean;
  canViewAllSales: boolean;
  canVoidSales: boolean;
  canViewReports: boolean;
  canManageExpenses: boolean;
  canManageStaff: boolean;
  canManageSettings: boolean;
}

export const ADMIN_PRIVILEGES: UserPrivileges = {
  canSell: true,
  canManageProducts: true,
  canAdjustStock: true,
  canProcessReturns: true,
  canGiveDiscounts: true,
  canViewAllSales: true,
  canVoidSales: true,
  canViewReports: true,
  canManageExpenses: true,
  canManageStaff: true,
  canManageSettings: true,
};

export const MANAGER_PRIVILEGES: UserPrivileges = {
  canSell: true,
  canManageProducts: true,
  canAdjustStock: true,
  canProcessReturns: true,
  canGiveDiscounts: true,
  canViewAllSales: true,
  canVoidSales: false,
  canViewReports: true,
  canManageExpenses: true,
  canManageStaff: false,
  canManageSettings: false,
};

export const SELLER_PRIVILEGES: UserPrivileges = {
  canSell: true,
  canManageProducts: false,
  canAdjustStock: false,
  canProcessReturns: true,
  canGiveDiscounts: true,
  canViewAllSales: false,
  canVoidSales: false,
  canViewReports: false,
  canManageExpenses: false,
  canManageStaff: false,
  canManageSettings: false,
};

export type AppSection =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'daily-sales'
  | 'reports'
  | 'expenses'
  | 'staff'
  | 'settings';

export interface StaffMember {
  id: string;
  name: string;
  username: string;
  password: string;
  role: UserRole;
  privileges: UserPrivileges;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariation {
  id: string;
  size: string;
  color: string;
  sku: string;
  stock: number;
  initialStock: number;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  sku: string;
  buyingPrice: number;
  sellingPrice: number;
  description?: string;
  imageDataUrl?: string;
  lowStockThreshold?: number;
  variations: ProductVariation[];
  createdAt: string;
  updatedAt: string;
  syncStatus?: 'local' | 'synced';
}

export interface CartItem {
  productId: string;
  productName: string;
  variationId: string;
  size: string;
  color: string;
  sku: string;
  quantity: number;
  maxStock: number;
  buyingPrice: number;
  sellingPrice: number;
  imageDataUrl?: string;
}

export interface HeldCart {
  id: string;
  label: string;
  customerName?: string;
  items: CartItem[];
  discountType: 'fixed' | 'percent';
  discountValue: string;
  discountReason: string;
  heldBy: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  variationId: string;
  size: string;
  color: string;
  sku: string;
  quantity: number;
  buyingPrice: number;
  sellingPrice: number;
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  items: SaleItem[];
  subtotal: number;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  discountAmount: number;
  discountReason?: string;
  total: number;
  totalCost: number;
  grossProfit: number;
  paymentMethod: string;
  amountTendered?: number;
  changeDue?: number;
  customerName?: string;
  sellerId: string;
  sellerName: string;
  status: 'completed' | 'voided';
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  createdAt: string;
  dateKey: string;
  syncStatus?: 'local' | 'synced';
}

export type InventoryLogType =
  | 'initial'
  | 'restock'
  | 'sale'
  | 'adjustment'
  | 'damaged'
  | 'missing'
  | 'return'
  | 'void_restore';

export interface InventoryLog {
  id: string;
  productId: string;
  productName: string;
  variationId: string;
  variationLabel: string;
  type: InventoryLogType;
  quantityChange: number;
  previousStock: number;
  newStock: number;
  reason: string;
  userId: string;
  userName: string;
  referenceId?: string;
  createdAt: string;
  dateKey: string;
}

export interface Expense {
  id: string;
  category: string;
  description: string;
  amount: number;
  dateKey: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface DayClosingSellerSummary {
  sellerId: string;
  sellerName: string;
  transactions: number;
  itemsSold: number;
  total: number;
}

export interface DayClosing {
  id: string;
  dateKey: string;
  openingStockCount: number;
  itemsSoldCount: number;
  returnsCount: number;
  remainingStockCount: number;
  totalSales: number;
  totalDiscounts: number;
  cashReceived: number;
  mobileMoneyReceived: number;
  otherPaymentsReceived: number;
  paymentBreakdown: Record<string, number>;
  discrepancyCount: number;
  sellersSummary: DayClosingSellerSummary[];
  notes: string;
  closedByUserId: string;
  closedByUserName: string;
  closedAt: string;
  status: 'closed';
}

export interface AuditLog {
  id: string;
  action: string;
  details: string;
  userId: string;
  userName: string;
  createdAt: string;
}

export interface ShopSettings {
  id: 'shop_settings';
  shopName: string;
  currencySymbol: string;
  lowStockThreshold: number;
  allowSellerDiscounts: boolean;
  maxSellerDiscountPercent: number;
  paymentMethods: string[];
  deviceId: string;
  updatedAt: string;
}

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  settings: ShopSettings;
  staff: StaffMember[];
  categories: Category[];
  products: Product[];
  sales: Sale[];
  inventoryLogs: InventoryLog[];
  expenses: Expense[];
  dayClosings: DayClosing[];
  auditLogs: AuditLog[];
}
