import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  Search,
  Shirt,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartItem,
  Category,
  HeldCart,
  Product,
  ProductVariation,
  Sale,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import {
  formatDateTime,
  formatMoney,
  formatTime,
  generateId,
  getProductTotalStock,
  getVariationLabel,
} from '../utils/format';

interface POSViewProps {
  products: Product[];
  categories: Category[];
  heldCarts: HeldCart[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onCompleteSale: (params: {
    cart: CartItem[];
    discountType: 'fixed' | 'percent';
    discountValue: number;
    discountReason?: string;
    paymentMethod: string;
    amountTendered?: number;
    customerName?: string;
  }) => Promise<Sale>;
  onHoldCart: (cart: HeldCart) => Promise<void>;
  onDeleteHeldCart: (id: string) => Promise<void>;
}

export const POSView: React.FC<POSViewProps> = ({
  products,
  categories,
  heldCarts,
  settings,
  currentUser,
  onCompleteSale,
  onHoldCart,
  onDeleteHeldCart,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const canDiscount =
    isAdmin || (currentUser.privileges.canGiveDiscounts && settings.allowSellerDiscounts);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [variationModalProduct, setVariationModalProduct] = useState<Product | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);

  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed');
  const [discountValue, setDiscountValue] = useState<string>('');
  const [discountReason, setDiscountReason] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>(
    settings.paymentMethods[0] ?? 'Cash'
  );
  const [amountTendered, setAmountTendered] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState<Sale | null>(null);

  const categoryName = (catId: string) =>
    categories.find((c) => c.id === catId)?.name ?? 'Other';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const matchMain =
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        categoryName(p.categoryId).toLowerCase().includes(q);
      const matchVar = p.variations.some(
        (v) =>
          v.size.toLowerCase().includes(q) ||
          v.color.toLowerCase().includes(q) ||
          v.sku.toLowerCase().includes(q)
      );
      return matchMain || matchVar;
    });
  }, [products, selectedCategory, searchQuery, categories]);

  const getInCartQty = (productId: string, variationId: string) =>
    cart.find((c) => c.productId === productId && c.variationId === variationId)?.quantity ?? 0;

  const addVariationToCart = (product: Product, variation: ProductVariation, qty = 1) => {
    setErrorMsg('');
    const currentInCart = getInCartQty(product.id, variation.id);
    if (variation.stock <= 0) {
      setErrorMsg(
        `${product.name} (${getVariationLabel(variation.size, variation.color)}) is out of stock.`
      );
      return;
    }
    if (currentInCart + qty > variation.stock) {
      setErrorMsg(`Only ${variation.stock} available in stock for ${product.name}.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (c) => c.productId === product.id && c.variationId === variation.id
      );
      if (existing) {
        return prev.map((c) =>
          c.productId === product.id && c.variationId === variation.id
            ? { ...c, quantity: c.quantity + qty }
            : c
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          variationId: variation.id,
          size: variation.size,
          color: variation.color,
          sku: variation.sku || product.sku,
          quantity: qty,
          maxStock: variation.stock,
          buyingPrice: 0,
          sellingPrice: product.sellingPrice,
          imageDataUrl: product.imageDataUrl,
        },
      ];
    });
  };

  const handleProductTap = (product: Product) => {
    const totalStock = getProductTotalStock(product.variations);
    if (totalStock <= 0) {
      setErrorMsg(`${product.name} is currently out of stock.`);
      return;
    }
    if (product.variations.length === 1) {
      addVariationToCart(product, product.variations[0], 1);
    } else {
      setVariationModalProduct(product);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    for (const p of products) {
      const exactVar = p.variations.find((v) => v.sku.toLowerCase() === q);
      if (exactVar) {
        e.preventDefault();
        addVariationToCart(p, exactVar, 1);
        setSearchQuery('');
        return;
      }
      if (p.sku.toLowerCase() === q) {
        e.preventDefault();
        handleProductTap(p);
        setSearchQuery('');
        return;
      }
    }
  };

  const updateCartQty = (productId: string, variationId: string, delta: number) => {
    setErrorMsg('');
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId || item.variationId !== variationId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          if (next > item.maxStock) {
            setErrorMsg(`Cannot exceed available stock (${item.maxStock}).`);
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const setCartQtyExact = (productId: string, variationId: string, val: number) => {
    setErrorMsg('');
    if (Number.isNaN(val) || val <= 0) {
      setCart((prev) =>
        prev.filter((c) => !(c.productId === productId && c.variationId === variationId))
      );
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId || item.variationId !== variationId) return item;
        if (val > item.maxStock) {
          setErrorMsg(`Only ${item.maxStock} available in stock.`);
          return { ...item, quantity: item.maxStock };
        }
        return { ...item, quantity: val };
      })
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + item.sellingPrice * item.quantity, 0);
  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const parsedDiscountNum = Math.max(0, parseFloat(discountValue) || 0);
  const rawDiscountAmount =
    discountType === 'percent'
      ? (subtotal * Math.min(100, parsedDiscountNum)) / 100
      : Math.min(subtotal, parsedDiscountNum);

  const maxSellerDiscountAmount = (subtotal * settings.maxSellerDiscountPercent) / 100;
  const discountExceedsSellerLimit =
    !isAdmin &&
    currentUser.role !== 'manager' &&
    canDiscount &&
    rawDiscountAmount > maxSellerDiscountAmount + 0.001;

  const effectiveDiscount = canDiscount
    ? Math.round(Math.min(subtotal, rawDiscountAmount) * 100) / 100
    : 0;
  const finalTotal = Math.max(0, Math.round((subtotal - effectiveDiscount) * 100) / 100);

  const isCashPayment = paymentMethod.toLowerCase().includes('cash');
  const tenderedNum = parseFloat(amountTendered);
  const hasValidTendered = !Number.isNaN(tenderedNum) && tenderedNum > 0;
  const changeDue =
    isCashPayment && hasValidTendered && tenderedNum >= finalTotal
      ? Math.round((tenderedNum - finalTotal) * 100) / 100
      : 0;

  const handleHoldCurrentCart = async () => {
    if (cart.length === 0) return;
    const held: HeldCart = {
      id: generateId('hold'),
      label: customerName.trim() || `${totalCartItems} items · ${formatTime(new Date().toISOString())}`,
      customerName: customerName.trim() || undefined,
      items: cart,
      discountType,
      discountValue,
      discountReason,
      heldBy: currentUser.name,
      createdAt: new Date().toISOString(),
    };
    await onHoldCart(held);
    setCart([]);
    setDiscountValue('');
    setDiscountReason('');
    setCustomerName('');
    setAmountTendered('');
    setMobileCartOpen(false);
  };

  const handleResumeHeldCart = async (held: HeldCart) => {
    // Revalidate stock against latest product inventory
    const refreshedItems: CartItem[] = [];
    for (const item of held.items) {
      const prod = products.find((p) => p.id === item.productId);
      const v = prod?.variations.find((vr) => vr.id === item.variationId);
      if (prod && v && v.stock > 0) {
        refreshedItems.push({
          ...item,
          maxStock: v.stock,
          quantity: Math.min(item.quantity, v.stock),
          sellingPrice: prod.sellingPrice,
        });
      }
    }
    setCart(refreshedItems);
    setDiscountType(held.discountType);
    setDiscountValue(held.discountValue);
    setDiscountReason(held.discountReason);
    setCustomerName(held.customerName ?? '');
    await onDeleteHeldCart(held.id);
    setHeldModalOpen(false);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (!canDiscount && parsedDiscountNum > 0) {
      setErrorMsg('You do not have permission to apply discounts.');
      return;
    }
    if (discountExceedsSellerLimit) {
      setErrorMsg(
        `Seller discount cannot exceed ${settings.maxSellerDiscountPercent}% (${formatMoney(
          maxSellerDiscountAmount,
          settings.currencySymbol
        )}).`
      );
      return;
    }
    if (isCashPayment && hasValidTendered && tenderedNum < finalTotal) {
      setErrorMsg('Cash received is less than the total amount.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const sale = await onCompleteSale({
        cart,
        discountType,
        discountValue: canDiscount ? parsedDiscountNum : 0,
        discountReason,
        paymentMethod,
        amountTendered: isCashPayment && hasValidTendered ? tenderedNum : undefined,
        customerName: customerName.trim() || undefined,
      });
      setCart([]);
      setDiscountValue('');
      setDiscountReason('');
      setCustomerName('');
      setAmountTendered('');
      setMobileCartOpen(false);
      setCompletedReceipt(sale);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to complete sale.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCartContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Current Sale</h2>
          <p className="text-xs text-slate-500">
            {currentUser.name} · {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleHoldCurrentCart}
                className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Hold</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setErrorMsg('');
                }}
                className="text-xs font-medium text-red-600 hover:text-red-700 px-2 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {cart.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
          <ShoppingBag className="w-10 h-10 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-600">Cart is empty</p>
          <p className="mt-1 text-xs text-slate-400">Tap any clothing item to add it here.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 my-2">
          {cart.map((item) => (
            <div
              key={`${item.productId}-${item.variationId}`}
              className="py-3 flex items-center gap-2.5"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {item.productName}
                </div>
                <div className="text-xs text-slate-500">
                  {getVariationLabel(item.size, item.color)} ·{' '}
                  <span className="font-mono tabular-nums">
                    {formatMoney(item.sellingPrice, settings.currencySymbol)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => updateCartQty(item.productId, item.variationId, -1)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={item.maxStock}
                  value={item.quantity}
                  onChange={(e) =>
                    setCartQtyExact(
                      item.productId,
                      item.variationId,
                      parseInt(e.target.value, 10)
                    )
                  }
                  className="w-11 h-[36px] text-center rounded-lg border border-slate-200 text-sm font-mono tabular-nums font-semibold"
                />
                <button
                  type="button"
                  onClick={() => updateCartQty(item.productId, item.variationId, 1)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="text-right min-w-[66px] shrink-0">
                <div className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {formatMoney(item.sellingPrice * item.quantity, settings.currencySymbol)}
                </div>
                <button
                  type="button"
                  onClick={() => updateCartQty(item.productId, item.variationId, -item.quantity)}
                  className="text-slate-400 hover:text-red-600 mt-0.5 cursor-pointer"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5 inline" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Checkout Controls */}
      <div className="pt-3 border-t border-slate-200 space-y-3">
        {cart.length > 0 && (
          <input
            type="text"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer name or phone (optional)"
            className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs"
          />
        )}

        {canDiscount && cart.length > 0 && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Discount{' '}
                {!isAdmin && currentUser.role !== 'manager'
                  ? `(Max ${settings.maxSellerDiscountPercent}%)`
                  : ''}
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setDiscountType('fixed')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    discountType === 'fixed' ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  {settings.currencySymbol}
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('percent')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    discountType === 'percent' ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  %
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === 'fixed' ? 'Amount' : 'Percent %'}
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums"
              />
              <input
                type="text"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="Reason (optional)"
                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Payment Method
          </label>
          <div className="grid grid-cols-2 gap-2">
            {settings.paymentMethods.map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors truncate cursor-pointer ${
                  paymentMethod === method
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {method}
              </button>
            ))}
          </div>
        </div>

        {/* Cash Received & Change Calculator */}
        {isCashPayment && cart.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">Cash Received</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setAmountTendered(String(finalTotal))}
                  className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Exact
                </button>
                {[10, 20, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountTendered(String(Math.ceil(finalTotal / amt) * amt))}
                    className="px-2 py-0.5 rounded-md border border-slate-300 bg-white text-[11px] font-mono text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {settings.currencySymbol}
                    {Math.ceil(finalTotal / amt) * amt}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <input
                type="number"
                min="0"
                step="0.01"
                value={amountTendered}
                onChange={(e) => setAmountTendered(e.target.value)}
                placeholder="Enter cash amount"
                className="flex-1 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums"
              />
              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-500">Change</div>
                <div className="text-sm font-bold font-mono tabular-nums text-blue-700">
                  {formatMoney(changeDue, settings.currencySymbol)}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1 pt-1 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">
              {formatMoney(subtotal, settings.currencySymbol)}
            </span>
          </div>
          {effectiveDiscount > 0 && (
            <div className="flex justify-between text-amber-700">
              <span>Discount</span>
              <span className="font-mono tabular-nums">
                -{formatMoney(effectiveDiscount, settings.currencySymbol)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
            <span>Total</span>
            <span className="font-mono tabular-nums text-lg text-blue-700">
              {formatMoney(finalTotal, settings.currencySymbol)}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || isSubmitting}
          onClick={handleCheckout}
          className="w-full min-h-[50px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          {isSubmitting
            ? 'Recording Sale...'
            : `Complete Sale · ${formatMoney(finalTotal, settings.currencySymbol)}`}
        </button>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Fast Catalog Search & Grid */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search item name, SKU, size, or colour (Enter for exact SKU)..."
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-11 pr-4 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          {heldCarts.length > 0 && (
            <button
              type="button"
              onClick={() => setHeldModalOpen(true)}
              className="min-h-[48px] px-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>Held ({heldCarts.length})</span>
            </button>
          )}
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            All ({products.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="lg:hidden rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Shirt className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              {products.length === 0
                ? 'No clothing products added yet.'
                : 'No products match your search or category.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {products.length === 0
                ? 'Add products from the Products tab to start selling.'
                : 'Try clearing the search box or switching to All categories.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredProducts.map((product) => {
              const totalStock = getProductTotalStock(product.variations);
              const outOfStock = totalStock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => handleProductTap(product)}
                  disabled={outOfStock}
                  className={`rounded-2xl border bg-white p-3.5 text-left transition-all flex flex-col justify-between min-h-[154px] shadow-xs ${
                    outOfStock
                      ? 'border-slate-200 opacity-55 cursor-not-allowed'
                      : 'border-slate-200 hover:border-blue-600 hover:shadow-sm active:scale-[0.99] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      {product.imageDataUrl ? (
                        <img
                          src={product.imageDataUrl}
                          alt={product.name}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-semibold text-sm shrink-0">
                          {product.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span
                        className={`text-xs font-mono tabular-nums font-semibold ${
                          outOfStock
                            ? 'text-red-600'
                            : totalStock <= (product.lowStockThreshold ?? settings.lowStockThreshold)
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {outOfStock ? 'Out (0)' : `${totalStock} left`}
                      </span>
                    </div>

                    <div className="mt-2.5 text-sm font-semibold text-slate-900 line-clamp-2">
                      {product.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 truncate">
                      {categoryName(product.categoryId)} · {product.variations.length}{' '}
                      {product.variations.length === 1 ? 'option' : 'options'}
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-base font-bold font-mono tabular-nums text-blue-700">
                      {formatMoney(product.sellingPrice, settings.currencySymbol)}
                    </span>
                    <span className="text-xs font-semibold text-blue-600">
                      {outOfStock ? 'Sold out' : '+ Add'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Desktop Pinned Cart */}
      <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sticky top-22 max-h-[calc(100vh-7rem)] overflow-y-auto">
        {renderCartContent()}
      </aside>

      {/* Mobile Sticky Bottom Cart Bar */}
      {cart.length > 0 && !mobileCartOpen && (
        <div className="lg:hidden fixed bottom-16 left-0 right-0 z-30 px-4 pb-2 pointer-events-none">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="pointer-events-auto w-full min-h-[52px] rounded-2xl bg-slate-900 text-white px-4 py-3 shadow-lg flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-5 h-5 text-blue-400" />
              <span className="text-sm font-semibold">
                {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'} in cart
              </span>
            </div>
            <span className="text-base font-bold font-mono tabular-nums">
              Pay {formatMoney(finalTotal, settings.currencySymbol)}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Cart Bottom Sheet */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="rounded-t-3xl bg-white border-t border-slate-200 p-5 pb-safe max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto" />
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close cart"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderCartContent()}
          </div>
        </div>
      )}

      {/* Held Carts Modal */}
      {heldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Held Sales</h3>
              <button
                type="button"
                onClick={() => setHeldModalOpen(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 max-h-[60vh] overflow-y-auto">
              {heldCarts.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{h.label}</div>
                    <div className="text-xs text-slate-500">
                      {h.items.reduce((s, i) => s + i.quantity, 0)} items · Held by {h.heldBy}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResumeHeldCart(h)}
                      className="min-h-[36px] px-3 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHeldCart(h.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="Discard held sale"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Variation Picker Modal */}
      {variationModalProduct && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 p-5 pb-safe shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {variationModalProduct.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select size & colour ·{' '}
                  <span className="font-mono font-semibold text-blue-700">
                    {formatMoney(variationModalProduct.sellingPrice, settings.currencySymbol)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariationModalProduct(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2 max-h-[55vh] overflow-y-auto">
              {variationModalProduct.variations.map((v) => {
                const inCart = getInCartQty(variationModalProduct.id, v.id);
                const remaining = v.stock - inCart;
                const unavailable = remaining <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={unavailable}
                    onClick={() => {
                      addVariationToCart(variationModalProduct, v, 1);
                      setVariationModalProduct(null);
                    }}
                    className={`w-full min-h-[56px] rounded-xl border px-4 py-3 flex items-center justify-between text-left transition-colors ${
                      unavailable
                        ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                        : 'border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {getVariationLabel(v.size, v.color)}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">
                        {v.sku || variationModalProduct.sku}
                        {inCart > 0 ? ` · ${inCart} in cart` : ''}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          unavailable ? 'text-red-600' : 'text-blue-700'
                        }`}
                      >
                        {unavailable ? 'Out of stock' : `${remaining} available`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Completed Sale Receipt Modal */}
      {completedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl">
            <div className="flex items-center gap-3 text-blue-600">
              <CheckCircle2 className="w-7 h-7 shrink-0" />
              <div>
                <h3 className="text-lg font-bold text-slate-900">{settings.shopName} Receipt</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {completedReceipt.receiptNumber} · {formatDateTime(completedReceipt.createdAt)}
                </p>
              </div>
            </div>

            <div className="mt-4 border-t border-b border-slate-200 py-3 space-y-2 max-h-[42vh] overflow-y-auto">
              {completedReceipt.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-sm gap-2">
                  <div>
                    <div className="font-medium text-slate-900">
                      {item.quantity}x {item.productName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {getVariationLabel(item.size, item.color)} @{' '}
                      {formatMoney(item.sellingPrice, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMoney(item.lineTotal, settings.currencySymbol)}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Payment</span>
                <span className="font-medium text-slate-900">{completedReceipt.paymentMethod}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Served By</span>
                <span>{completedReceipt.sellerName}</span>
              </div>
              {completedReceipt.customerName && (
                <div className="flex justify-between text-slate-600">
                  <span>Customer</span>
                  <span>{completedReceipt.customerName}</span>
                </div>
              )}
              {completedReceipt.discountAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoney(completedReceipt.discountAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Paid</span>
                <span className="font-mono tabular-nums text-blue-700">
                  {formatMoney(completedReceipt.total, settings.currencySymbol)}
                </span>
              </div>
              {completedReceipt.amountTendered !== undefined && (
                <>
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Cash Received</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(completedReceipt.amountTendered, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-semibold text-blue-700">
                    <span>Change Due</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(completedReceipt.changeDue ?? 0, settings.currencySymbol)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 flex items-center gap-3 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => setCompletedReceipt(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                New Sale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
