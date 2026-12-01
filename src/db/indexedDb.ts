import {
  ADMIN_PRIVILEGES,
  AppBackupPayload,
  AuditLog,
  CartItem,
  Category,
  DayClosing,
  Expense,
  HeldCart,
  InventoryLog,
  InventoryLogType,
  MANAGER_PRIVILEGES,
  Product,
  Sale,
  SaleItem,
  SELLER_PRIVILEGES,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import { generateId, getLocalDateKey, getVariationLabel } from '../utils/format';

const DB_NAME = 'threadledger_pos_db';
const DB_VERSION = 2;

const STORES = {
  settings: 'settings',
  staff: 'staff',
  categories: 'categories',
  products: 'products',
  sales: 'sales',
  inventoryLogs: 'inventoryLogs',
  expenses: 'expenses',
  dayClosings: 'dayClosings',
  auditLogs: 'auditLogs',
  heldCarts: 'heldCarts',
} as const;

const DEFAULT_CATEGORY_NAMES = [
  'T-shirts',
  'Jeans',
  'Trousers',
  'Shirts',
  'Dresses',
  'Shoes',
  'Jackets',
  'Shorts',
  'Accessories',
  'Other',
];

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.staff)) {
        db.createObjectStore(STORES.staff, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.categories)) {
        db.createObjectStore(STORES.categories, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.products)) {
        const store = db.createObjectStore(STORES.products, { keyPath: 'id' });
        store.createIndex('categoryId', 'categoryId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.sales)) {
        const store = db.createObjectStore(STORES.sales, { keyPath: 'id' });
        store.createIndex('dateKey', 'dateKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.inventoryLogs)) {
        const store = db.createObjectStore(STORES.inventoryLogs, { keyPath: 'id' });
        store.createIndex('dateKey', 'dateKey', { unique: false });
        store.createIndex('productId', 'productId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.expenses)) {
        const store = db.createObjectStore(STORES.expenses, { keyPath: 'id' });
        store.createIndex('dateKey', 'dateKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.dayClosings)) {
        db.createObjectStore(STORES.dayClosings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.auditLogs)) {
        db.createObjectStore(STORES.auditLogs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.heldCarts)) {
        db.createObjectStore(STORES.heldCarts, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return reqToPromise(store.getAll() as IDBRequest<T[]>);
}

function normalizeStaffMember(raw: StaffMember & { pin?: string }): StaffMember {
  const rawRole = (raw.role as string) === 'owner' ? 'admin' : raw.role || 'seller';
  const defaultPrivs =
    rawRole === 'admin'
      ? ADMIN_PRIVILEGES
      : rawRole === 'manager'
      ? MANAGER_PRIVILEGES
      : SELLER_PRIVILEGES;

  return {
    id: raw.id,
    name: raw.name,
    username:
      raw.username?.trim() ||
      (rawRole === 'admin' ? 'admin' : raw.name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'),
    password: raw.password ?? raw.pin ?? (rawRole === 'admin' ? 'admin' : ''),
    role: rawRole,
    privileges: raw.privileges ? { ...defaultPrivs, ...raw.privileges } : { ...defaultPrivs },
    active: raw.active !== false,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export interface ShopSnapshot {
  settings: ShopSettings;
  staff: StaffMember[];
  categories: Category[];
  products: Product[];
  sales: Sale[];
  inventoryLogs: InventoryLog[];
  expenses: Expense[];
  dayClosings: DayClosing[];
  auditLogs: AuditLog[];
  heldCarts: HeldCart[];
}

export const shopDb = {
  async initAndLoadAll(): Promise<ShopSnapshot> {
    const db = await openDB();
    try {
      const [
        settingsList,
        staffRawList,
        categoriesList,
        productsList,
        salesList,
        inventoryLogsList,
        expensesList,
        dayClosingsList,
        auditLogsList,
        heldCartsList,
      ] = await Promise.all([
        getAllFromStore<ShopSettings>(db, STORES.settings),
        getAllFromStore<StaffMember & { pin?: string }>(db, STORES.staff),
        getAllFromStore<Category>(db, STORES.categories),
        getAllFromStore<Product>(db, STORES.products),
        getAllFromStore<Sale>(db, STORES.sales),
        getAllFromStore<InventoryLog>(db, STORES.inventoryLogs),
        getAllFromStore<Expense>(db, STORES.expenses),
        getAllFromStore<DayClosing>(db, STORES.dayClosings),
        getAllFromStore<AuditLog>(db, STORES.auditLogs),
        getAllFromStore<HeldCart>(db, STORES.heldCarts),
      ]);

      const now = new Date().toISOString();
      let settings = settingsList.find((s) => s.id === 'shop_settings');
      let staff = staffRawList.map(normalizeStaffMember);
      let categories = categoriesList;

      // Ensure at least one active admin with default admin/admin exists on first run or migration
      const hasAdmin = staff.some((s) => s.role === 'admin' && s.active);
      const needsStaffMigration =
        staffRawList.some((r) => !r.username || !r.privileges || (r.role as string) === 'owner') ||
        !hasAdmin;

      const needsInit = !settings || staff.length === 0 || categories.length === 0 || needsStaffMigration;
      if (needsInit) {
        const tx = db.transaction([STORES.settings, STORES.staff, STORES.categories], 'readwrite');
        if (!settings) {
          settings = {
            id: 'shop_settings',
            shopName: 'Mai Jnr Shop',
            currencySymbol: '$',
            lowStockThreshold: 3,
            allowSellerDiscounts: true,
            maxSellerDiscountPercent: 15,
            paymentMethods: ['Cash', 'Mobile Money', 'Card', 'Bank Transfer'],
            deviceId: generateId('dev'),
            updatedAt: now,
          };
          tx.objectStore(STORES.settings).put(settings);
        }

        if (staff.length === 0) {
          const defaultAdmin: StaffMember = {
            id: generateId('usr'),
            name: 'Shop Admin',
            username: 'admin',
            password: 'admin',
            role: 'admin',
            privileges: { ...ADMIN_PRIVILEGES },
            active: true,
            createdAt: now,
            updatedAt: now,
          };
          tx.objectStore(STORES.staff).put(defaultAdmin);
          staff = [defaultAdmin];
        } else if (needsStaffMigration) {
          const staffStore = tx.objectStore(STORES.staff);
          // If an old Shop Owner had pin 1234 and username admin, make sure admin/admin or existing password works smoothly
          staff = staff.map((m) => {
            if (m.role === 'admin' && m.username === 'admin' && m.password === '1234') {
              return { ...m, name: m.name === 'Shop Owner' ? 'Shop Admin' : m.name, password: 'admin' };
            }
            return m;
          });
          if (!staff.some((s) => s.role === 'admin' && s.active)) {
            staff.unshift({
              id: generateId('usr'),
              name: 'Shop Admin',
              username: 'admin',
              password: 'admin',
              role: 'admin',
              privileges: { ...ADMIN_PRIVILEGES },
              active: true,
              createdAt: now,
              updatedAt: now,
            });
          }
          staff.forEach((m) => staffStore.put(m));
        }

        if (categories.length === 0) {
          categories = DEFAULT_CATEGORY_NAMES.map((name, idx) => ({
            id: generateId('cat'),
            name,
            sortOrder: idx + 1,
            createdAt: now,
            updatedAt: now,
          }));
          const catStore = tx.objectStore(STORES.categories);
          categories.forEach((c) => catStore.put(c));
        }

        await txDone(tx);
      }

      return {
        settings: settings!,
        staff: staff.sort(
          (a, b) =>
            (a.role === 'admin' ? -1 : b.role === 'admin' ? 1 : 0) ||
            a.name.localeCompare(b.name)
        ),
        categories: categories.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
        products: productsList.sort((a, b) => a.name.localeCompare(b.name)),
        sales: salesList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        inventoryLogs: inventoryLogsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        expenses: expensesList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        dayClosings: dayClosingsList.sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
        auditLogs: auditLogsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        heldCarts: heldCartsList.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      };
    } finally {
      db.close();
    }
  },

  async saveSettings(settings: ShopSettings, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.settings, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.settings).put({
        ...settings,
        updatedAt: new Date().toISOString(),
      });
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Updated Shop Settings',
        details: `Updated settings for ${settings.shopName}`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveCategory(category: Category, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.categories, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.categories).put(category);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Saved Category',
        details: `Category: ${category.name}`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async deleteCategory(categoryId: string, categoryName: string, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.categories, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.categories).delete(categoryId);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Deleted Category',
        details: `Removed category: ${categoryName}`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveProduct(product: Product, isNew: boolean, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const now = new Date().toISOString();
      const dateKey = getLocalDateKey();
      const tx = db.transaction([STORES.products, STORES.inventoryLogs, STORES.auditLogs], 'readwrite');
      const prodStore = tx.objectStore(STORES.products);
      const logStore = tx.objectStore(STORES.inventoryLogs);

      if (!isNew) {
        const existing = await reqToPromise(prodStore.get(product.id) as IDBRequest<Product | undefined>);
        if (existing) {
          for (const v of product.variations) {
            const prevVar = existing.variations.find((pv) => pv.id === v.id);
            const prevStock = prevVar ? prevVar.stock : 0;
            if (v.stock !== prevStock) {
              logStore.put({
                id: generateId('inv'),
                productId: product.id,
                productName: product.name,
                variationId: v.id,
                variationLabel: getVariationLabel(v.size, v.color),
                type: prevVar ? 'adjustment' : 'initial',
                quantityChange: v.stock - prevStock,
                previousStock: prevStock,
                newStock: v.stock,
                reason: prevVar ? 'Edited via Product Form' : 'New variation added',
                userId: user.id,
                userName: user.name,
                createdAt: now,
                dateKey,
              } satisfies InventoryLog);
            }
          }
        }
      } else {
        for (const v of product.variations) {
          if (v.stock > 0) {
            logStore.put({
              id: generateId('inv'),
              productId: product.id,
              productName: product.name,
              variationId: v.id,
              variationLabel: getVariationLabel(v.size, v.color),
              type: 'initial',
              quantityChange: v.stock,
              previousStock: 0,
              newStock: v.stock,
              reason: 'Initial stock created',
              userId: user.id,
              userName: user.name,
              createdAt: now,
              dateKey,
            } satisfies InventoryLog);
          }
        }
      }

      prodStore.put({
        ...product,
        updatedAt: now,
        syncStatus: 'local',
      });

      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: isNew ? 'Added Product' : 'Updated Product',
        details: `${product.name} (${product.sku})`,
        userId: user.id,
        userName: user.name,
        createdAt: now,
      } satisfies AuditLog);

      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async deleteProduct(productId: string, productName: string, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.products, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.products).delete(productId);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Deleted Product',
        details: `Deleted ${productName}`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveHeldCart(cart: HeldCart): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction(STORES.heldCarts, 'readwrite');
      tx.objectStore(STORES.heldCarts).put(cart);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async deleteHeldCart(id: string): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction(STORES.heldCarts, 'readwrite');
      tx.objectStore(STORES.heldCarts).delete(id);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async completeSaleTransaction(params: {
    cart: CartItem[];
    discountType: 'fixed' | 'percent';
    discountValue: number;
    discountReason?: string;
    paymentMethod: string;
    amountTendered?: number;
    customerName?: string;
    seller: StaffMember;
  }): Promise<Sale> {
    const db = await openDB();
    try {
      const now = new Date().toISOString();
      const dateKey = getLocalDateKey();
      const tx = db.transaction([STORES.products, STORES.sales, STORES.inventoryLogs, STORES.auditLogs], 'readwrite');
      const prodStore = tx.objectStore(STORES.products);
      const saleStore = tx.objectStore(STORES.sales);
      const logStore = tx.objectStore(STORES.inventoryLogs);

      const saleItems: SaleItem[] = [];
      let subtotal = 0;

      const prodCache = new Map<string, Product>();

      for (const item of params.cart) {
        let product = prodCache.get(item.productId);
        if (!product) {
          product = await reqToPromise(prodStore.get(item.productId) as IDBRequest<Product | undefined>);
          if (!product) {
            throw new Error(`Product "${item.productName}" no longer exists.`);
          }
          prodCache.set(item.productId, product);
        }

        const varIndex = product.variations.findIndex((v) => v.id === item.variationId);
        if (varIndex === -1) {
          throw new Error(`Variation for "${item.productName}" not found.`);
        }

        const variation = product.variations[varIndex];
        if (item.quantity <= 0) {
          throw new Error(`Invalid quantity for "${item.productName}".`);
        }
        if (variation.stock < item.quantity) {
          throw new Error(
            `Not enough stock for ${item.productName} (${getVariationLabel(variation.size, variation.color)}). Available: ${variation.stock}`
          );
        }

        const prevStock = variation.stock;
        const newStock = prevStock - item.quantity;
        product.variations[varIndex] = {
          ...variation,
          stock: newStock,
        };
        product.updatedAt = now;

        const lineTotal = item.sellingPrice * item.quantity;
        subtotal += lineTotal;

        saleItems.push({
          productId: product.id,
          productName: product.name,
          variationId: variation.id,
          size: variation.size,
          color: variation.color,
          sku: variation.sku || product.sku,
          quantity: item.quantity,
          buyingPrice: 0,
          sellingPrice: item.sellingPrice,
          lineTotal,
          lineCost: 0,
          lineProfit: lineTotal,
        });

        logStore.put({
          id: generateId('inv'),
          productId: product.id,
          productName: product.name,
          variationId: variation.id,
          variationLabel: getVariationLabel(variation.size, variation.color),
          type: 'sale',
          quantityChange: -item.quantity,
          previousStock: prevStock,
          newStock,
          reason: `Sold via POS (${params.paymentMethod})`,
          userId: params.seller.id,
          userName: params.seller.name,
          createdAt: now,
          dateKey,
        } satisfies InventoryLog);
      }

      for (const prod of prodCache.values()) {
        prodStore.put(prod);
      }

      let discountAmount = 0;
      if (params.discountValue > 0) {
        if (params.discountType === 'percent') {
          discountAmount = Math.min(subtotal, (subtotal * Math.min(100, params.discountValue)) / 100);
        } else {
          discountAmount = Math.min(subtotal, params.discountValue);
        }
      }
      discountAmount = Math.round(discountAmount * 100) / 100;
      const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);

      const tendered =
        typeof params.amountTendered === 'number' && !Number.isNaN(params.amountTendered)
          ? Math.round(params.amountTendered * 100) / 100
          : undefined;
      const changeDue =
        tendered !== undefined && tendered >= total
          ? Math.round((tendered - total) * 100) / 100
          : undefined;

      const receiptNumber = `MJS-${dateKey.replace(/-/g, '').slice(2)}-${Math.floor(1000 + Math.random() * 9000)}`;
      const sale: Sale = {
        id: generateId('sale'),
        receiptNumber,
        items: saleItems,
        subtotal,
        discountType: params.discountType,
        discountValue: params.discountValue,
        discountAmount,
        discountReason: params.discountReason?.trim() || undefined,
        total,
        totalCost: 0,
        grossProfit: total,
        paymentMethod: params.paymentMethod,
        amountTendered: tendered,
        changeDue,
        customerName: params.customerName?.trim() || undefined,
        sellerId: params.seller.id,
        sellerName: params.seller.name,
        status: 'completed',
        createdAt: now,
        dateKey,
        syncStatus: 'local',
      };

      saleStore.put(sale);

      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Completed Sale',
        details: `${receiptNumber} · ${saleItems.reduce((s, i) => s + i.quantity, 0)} items · ${params.paymentMethod}`,
        userId: params.seller.id,
        userName: params.seller.name,
        createdAt: now,
      } satisfies AuditLog);

      await txDone(tx);
      return sale;
    } finally {
      db.close();
    }
  },

  async voidSaleTransaction(saleId: string, reason: string, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const now = new Date().toISOString();
      const dateKey = getLocalDateKey();
      const tx = db.transaction([STORES.sales, STORES.products, STORES.inventoryLogs, STORES.auditLogs], 'readwrite');
      const saleStore = tx.objectStore(STORES.sales);
      const prodStore = tx.objectStore(STORES.products);
      const logStore = tx.objectStore(STORES.inventoryLogs);

      const sale = await reqToPromise(saleStore.get(saleId) as IDBRequest<Sale | undefined>);
      if (!sale) throw new Error('Sale record not found.');
      if (sale.status === 'voided') throw new Error('This sale is already voided.');

      for (const item of sale.items) {
        const product = await reqToPromise(prodStore.get(item.productId) as IDBRequest<Product | undefined>);
        if (product) {
          const idx = product.variations.findIndex((v) => v.id === item.variationId);
          if (idx !== -1) {
            const prev = product.variations[idx].stock;
            const next = prev + item.quantity;
            product.variations[idx] = { ...product.variations[idx], stock: next };
            product.updatedAt = now;
            prodStore.put(product);

            logStore.put({
              id: generateId('inv'),
              productId: product.id,
              productName: product.name,
              variationId: item.variationId,
              variationLabel: getVariationLabel(item.size, item.color),
              type: 'void_restore',
              quantityChange: item.quantity,
              previousStock: prev,
              newStock: next,
              reason: `Voided ${sale.receiptNumber}: ${reason}`,
              userId: user.id,
              userName: user.name,
              referenceId: sale.id,
              createdAt: now,
              dateKey,
            } satisfies InventoryLog);
          }
        }
      }

      saleStore.put({
        ...sale,
        status: 'voided',
        voidReason: reason,
        voidedBy: user.name,
        voidedAt: now,
      });

      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Voided Sale',
        details: `Voided ${sale.receiptNumber} (${reason})`,
        userId: user.id,
        userName: user.name,
        createdAt: now,
      } satisfies AuditLog);

      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async adjustStockTransaction(params: {
    productId: string;
    variationId: string;
    type: Exclude<InventoryLogType, 'initial' | 'sale' | 'void_restore'>;
    quantity: number;
    isSetExact?: boolean;
    reason: string;
    user: StaffMember;
  }): Promise<void> {
    const db = await openDB();
    try {
      const now = new Date().toISOString();
      const dateKey = getLocalDateKey();
      const tx = db.transaction([STORES.products, STORES.inventoryLogs, STORES.auditLogs], 'readwrite');
      const prodStore = tx.objectStore(STORES.products);
      const product = await reqToPromise(prodStore.get(params.productId) as IDBRequest<Product | undefined>);
      if (!product) throw new Error('Product not found.');

      const idx = product.variations.findIndex((v) => v.id === params.variationId);
      if (idx === -1) throw new Error('Product variation not found.');

      const v = product.variations[idx];
      const prevStock = v.stock;
      let newStock = prevStock;

      if (params.type === 'restock' || params.type === 'return') {
        newStock = prevStock + Math.abs(params.quantity);
      } else if (params.type === 'damaged' || params.type === 'missing') {
        newStock = Math.max(0, prevStock - Math.abs(params.quantity));
      } else if (params.type === 'adjustment') {
        newStock = params.isSetExact
          ? Math.max(0, params.quantity)
          : Math.max(0, prevStock + params.quantity);
      }

      const delta = newStock - prevStock;
      product.variations[idx] = {
        ...v,
        stock: newStock,
        initialStock: params.type === 'restock' ? v.initialStock + Math.abs(params.quantity) : v.initialStock,
      };
      product.updatedAt = now;
      prodStore.put(product);

      const label = getVariationLabel(v.size, v.color);
      tx.objectStore(STORES.inventoryLogs).put({
        id: generateId('inv'),
        productId: product.id,
        productName: product.name,
        variationId: v.id,
        variationLabel: label,
        type: params.type,
        quantityChange: delta,
        previousStock: prevStock,
        newStock,
        reason: params.reason.trim() || params.type,
        userId: params.user.id,
        userName: params.user.name,
        createdAt: now,
        dateKey,
      } satisfies InventoryLog);

      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: `Stock ${params.type}`,
        details: `${product.name} (${label}): ${prevStock} -> ${newStock} (${params.reason})`,
        userId: params.user.id,
        userName: params.user.name,
        createdAt: now,
      } satisfies AuditLog);

      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveExpense(expense: Expense, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.expenses, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.expenses).put(expense);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Recorded Expense',
        details: `${expense.category}: ${expense.description} (${expense.amount})`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async deleteExpense(expenseId: string, label: string, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.expenses, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.expenses).delete(expenseId);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Deleted Expense',
        details: label,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveStaffMember(member: StaffMember, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.staff, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.staff).put(member);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Updated User Account',
        details: `${member.name} (@${member.username} · ${member.role}, ${
          member.active ? 'Active' : 'Inactive'
        })`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async saveDayClosing(closing: DayClosing, user: StaffMember): Promise<void> {
    const db = await openDB();
    try {
      const tx = db.transaction([STORES.dayClosings, STORES.auditLogs], 'readwrite');
      tx.objectStore(STORES.dayClosings).put(closing);
      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Closed Day Records',
        details: `Closed ${closing.dateKey} · Total sales: ${closing.totalSales}`,
        userId: user.id,
        userName: user.name,
        createdAt: new Date().toISOString(),
      } satisfies AuditLog);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async exportFullBackup(): Promise<AppBackupPayload> {
    const snapshot = await this.initAndLoadAll();
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: snapshot.settings,
      staff: snapshot.staff,
      categories: snapshot.categories,
      products: snapshot.products,
      sales: snapshot.sales,
      inventoryLogs: snapshot.inventoryLogs,
      expenses: snapshot.expenses,
      dayClosings: snapshot.dayClosings,
      auditLogs: snapshot.auditLogs,
    };
  },

  async restoreFullBackup(payload: AppBackupPayload): Promise<void> {
    if (!payload || !payload.settings || !Array.isArray(payload.staff) || !Array.isArray(payload.categories)) {
      throw new Error('Invalid backup file format.');
    }
    const db = await openDB();
    try {
      const storeNames = Object.values(STORES);
      const tx = db.transaction(storeNames, 'readwrite');
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      tx.objectStore(STORES.settings).put(payload.settings);
      payload.staff.map(normalizeStaffMember).forEach((item) => tx.objectStore(STORES.staff).put(item));
      payload.categories.forEach((item) => tx.objectStore(STORES.categories).put(item));
      (payload.products ?? []).forEach((item) => tx.objectStore(STORES.products).put(item));
      (payload.sales ?? []).forEach((item) => tx.objectStore(STORES.sales).put(item));
      (payload.inventoryLogs ?? []).forEach((item) => tx.objectStore(STORES.inventoryLogs).put(item));
      (payload.expenses ?? []).forEach((item) => tx.objectStore(STORES.expenses).put(item));
      (payload.dayClosings ?? []).forEach((item) => tx.objectStore(STORES.dayClosings).put(item));
      (payload.auditLogs ?? []).forEach((item) => tx.objectStore(STORES.auditLogs).put(item));
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async seedStarterClothingCatalog(categories: Category[], user: StaffMember): Promise<void> {
    const findCat = (name: string) =>
      categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? categories[0]?.id ?? '';
    const now = new Date().toISOString();
    const dateKey = getLocalDateKey();

    const starterProducts: Product[] = [
      {
        id: generateId('prd'),
        name: 'Classic Cotton Crew Tee',
        categoryId: findCat('T-shirts'),
        sku: 'TEE-101',
        buyingPrice: 0,
        sellingPrice: 15,
        description: '100% combed cotton unisex t-shirt.',
        lowStockThreshold: 4,
        variations: [
          { id: generateId('var'), size: 'M', color: 'Black', sku: 'TEE-101-M-BLK', stock: 12, initialStock: 12 },
          { id: generateId('var'), size: 'L', color: 'Black', sku: 'TEE-101-L-BLK', stock: 8, initialStock: 8 },
          { id: generateId('var'), size: 'M', color: 'White', sku: 'TEE-101-M-WHT', stock: 10, initialStock: 10 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: generateId('prd'),
        name: 'Slim Fit Stretch Denim',
        categoryId: findCat('Jeans'),
        sku: 'JNS-204',
        buyingPrice: 0,
        sellingPrice: 35,
        description: 'Everyday dark wash denim jeans.',
        lowStockThreshold: 3,
        variations: [
          { id: generateId('var'), size: '30', color: 'Indigo', sku: 'JNS-204-30-IND', stock: 6, initialStock: 6 },
          { id: generateId('var'), size: '32', color: 'Indigo', sku: 'JNS-204-32-IND', stock: 9, initialStock: 9 },
          { id: generateId('var'), size: '34', color: 'Charcoal', sku: 'JNS-204-34-CHR', stock: 3, initialStock: 3 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: generateId('prd'),
        name: 'Oxford Button-Down Shirt',
        categoryId: findCat('Shirts'),
        sku: 'SHT-308',
        buyingPrice: 0,
        sellingPrice: 28,
        description: 'Long-sleeve tailored oxford shirt.',
        lowStockThreshold: 3,
        variations: [
          { id: generateId('var'), size: 'M', color: 'Sky Blue', sku: 'SHT-308-M-BLU', stock: 5, initialStock: 5 },
          { id: generateId('var'), size: 'L', color: 'White', sku: 'SHT-308-L-WHT', stock: 7, initialStock: 7 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: generateId('prd'),
        name: 'Floral Midi Wrap Dress',
        categoryId: findCat('Dresses'),
        sku: 'DRS-412',
        buyingPrice: 0,
        sellingPrice: 42,
        description: 'Lightweight breathable wrap dress.',
        lowStockThreshold: 2,
        variations: [
          { id: generateId('var'), size: 'S', color: 'Emerald', sku: 'DRS-412-S-EMR', stock: 4, initialStock: 4 },
          { id: generateId('var'), size: 'M', color: 'Navy', sku: 'DRS-412-M-NVY', stock: 6, initialStock: 6 },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: generateId('prd'),
        name: 'Canvas Low Sneakers',
        categoryId: findCat('Shoes'),
        sku: 'SHO-505',
        buyingPrice: 0,
        sellingPrice: 45,
        description: 'Rubber-sole everyday canvas sneakers.',
        lowStockThreshold: 3,
        variations: [
          { id: generateId('var'), size: '41', color: 'White', sku: 'SHO-505-41-WHT', stock: 4, initialStock: 4 },
          { id: generateId('var'), size: '42', color: 'Black', sku: 'SHO-505-42-BLK', stock: 5, initialStock: 5 },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ];

    const db = await openDB();
    try {
      const tx = db.transaction([STORES.products, STORES.inventoryLogs, STORES.auditLogs], 'readwrite');
      const prodStore = tx.objectStore(STORES.products);
      const logStore = tx.objectStore(STORES.inventoryLogs);

      for (const p of starterProducts) {
        prodStore.put(p);
        for (const v of p.variations) {
          logStore.put({
            id: generateId('inv'),
            productId: p.id,
            productName: p.name,
            variationId: v.id,
            variationLabel: getVariationLabel(v.size, v.color),
            type: 'initial',
            quantityChange: v.stock,
            previousStock: 0,
            newStock: v.stock,
            reason: 'Starter catalog added',
            userId: user.id,
            userName: user.name,
            createdAt: now,
            dateKey,
          } satisfies InventoryLog);
        }
      }

      tx.objectStore(STORES.auditLogs).put({
        id: generateId('aud'),
        action: 'Added Starter Catalog',
        details: `Added ${starterProducts.length} clothing products`,
        userId: user.id,
        userName: user.name,
        createdAt: now,
      } satisfies AuditLog);

      await txDone(tx);
    } finally {
      db.close();
    }
  },
};
