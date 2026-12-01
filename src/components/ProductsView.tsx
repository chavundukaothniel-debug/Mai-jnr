import React, { useMemo, useState } from 'react';
import {
  Edit3,
  ImagePlus,
  Plus,
  Search,
  Shirt,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  Product,
  ProductVariation,
  ShopSettings,
  StaffMember,
} from '../types/shop';
import {
  compressImageFile,
  formatMoney,
  generateId,
  getProductTotalStock,
  getVariationLabel,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface ProductsViewProps {
  products: Product[];
  categories: Category[];
  settings: ShopSettings;
  currentUser: StaffMember;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onDeleteProduct: (productId: string, productName: string) => Promise<void>;
  onSeedStarter: () => Promise<void>;
}

interface VariationDraft {
  id: string;
  size: string;
  color: string;
  sku: string;
  stock: string;
  initialStock: number;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  categories,
  settings,
  currentUser,
  onSaveProduct,
  onDeleteProduct,
  onSeedStarter,
}) => {
  const isOwner =
    currentUser.role === 'admin' || currentUser.privileges.canManageProducts;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [variations, setVariations] = useState<VariationDraft[]>([]);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? 'Other';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.variations.some(
          (v) => v.size.toLowerCase().includes(q) || v.color.toLowerCase().includes(q)
        )
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const openNewProductModal = () => {
    setEditingProduct(null);
    setName('');
    setCategoryId(categories[0]?.id ?? '');
    setSku(`CL-${Math.floor(100 + Math.random() * 900)}`);
    setSellingPrice('');
    setLowStockThreshold(String(settings.lowStockThreshold));
    setDescription('');
    setImageDataUrl(undefined);
    setVariations([
      { id: generateId('var'), size: 'M', color: 'Black', sku: '', stock: '0', initialStock: 0 },
    ]);
    setFormError('');
    setModalOpen(true);
  };

  const openEditProductModal = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setCategoryId(p.categoryId);
    setSku(p.sku);
    setSellingPrice(String(p.sellingPrice));
    setLowStockThreshold(String(p.lowStockThreshold ?? settings.lowStockThreshold));
    setDescription(p.description ?? '');
    setImageDataUrl(p.imageDataUrl);
    setVariations(
      p.variations.map((v) => ({
        id: v.id,
        size: v.size,
        color: v.color,
        sku: v.sku,
        stock: String(v.stock),
        initialStock: v.initialStock,
      }))
    );
    setFormError('');
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setImageDataUrl(dataUrl);
    } catch {
      setFormError('Could not load selected image.');
    }
  };

  const addVariationRow = () => {
    setVariations((prev) => [
      ...prev,
      { id: generateId('var'), size: '', color: '', sku: '', stock: '0', initialStock: 0 },
    ]);
  };

  const updateVariationRow = (id: string, field: keyof VariationDraft, value: string) => {
    setVariations((prev) =>
      prev.map((v) => (v.id === id ? { ...v, [field]: value } : v))
    );
  };

  const removeVariationRow = (id: string) => {
    if (variations.length <= 1) return;
    setVariations((prev) => prev.filter((v) => v.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    const sellNum = parseFloat(sellingPrice);
    if (Number.isNaN(sellNum) || sellNum <= 0) {
      setFormError('Enter a valid price.');
      return;
    }

    const cleanVariations: ProductVariation[] = variations.map((v, idx) => {
      const qty = Math.max(0, parseInt(v.stock, 10) || 0);
      const sizeVal = v.size.trim() || 'One Size';
      const colorVal = v.color.trim() || 'Default';
      return {
        id: v.id,
        size: sizeVal,
        color: colorVal,
        sku: v.sku.trim() || `${sku.trim() || 'SKU'}-${idx + 1}`,
        stock: qty,
        initialStock: editingProduct ? v.initialStock : qty,
      };
    });

    const now = new Date().toISOString();
    const product: Product = {
      id: editingProduct ? editingProduct.id : generateId('prd'),
      name: name.trim(),
      categoryId: categoryId || categories[0]?.id || '',
      sku: sku.trim() || `CL-${Date.now().toString().slice(-4)}`,
      buyingPrice: 0,
      sellingPrice: sellNum,
      lowStockThreshold: Math.max(0, parseInt(lowStockThreshold, 10) || settings.lowStockThreshold),
      description: description.trim() || undefined,
      imageDataUrl,
      variations: cleanVariations,
      createdAt: editingProduct ? editingProduct.createdAt : now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await onSaveProduct(product, !editingProduct);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Clothing Products</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isOwner
              ? 'Manage items, sizes, colours, and prices.'
              : 'View product prices and available sizes/colours.'}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={openNewProductModal}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        )}
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product name, SKU, size, or colour..."
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-800"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Shirt className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-medium text-slate-700">No products found</p>
          {products.length === 0 && isOwner && (
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={openNewProductModal}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Add First Product
              </button>
              <button
                type="button"
                onClick={onSeedStarter}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Load 5 Starter Items
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProducts.map((product) => {
            const totalStock = getProductTotalStock(product.variations);
            return (
              <div
                key={product.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  {product.imageDataUrl ? (
                    <img
                      src={product.imageDataUrl}
                      alt={product.name}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-base shrink-0">
                      {product.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {product.name}
                      </h3>
                      <span className="text-xs font-mono text-slate-500 shrink-0">
                        {product.sku}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {categoryName(product.categoryId)} · Total Stock:{' '}
                      <span className="font-mono font-semibold text-slate-800">{totalStock}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-base font-bold font-mono tabular-nums text-blue-700">
                        {formatMoney(product.sellingPrice, settings.currencySymbol)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Variations Summary */}
                <div className="border-t border-slate-100 pt-2.5 space-y-1">
                  {product.variations.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between text-xs text-slate-600"
                    >
                      <span>{getVariationLabel(v.size, v.color)}</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          v.stock === 0
                            ? 'text-red-600'
                            : v.stock <= (product.lowStockThreshold ?? settings.lowStockThreshold)
                            ? 'text-amber-700'
                            : 'text-slate-800'
                        }`}
                      >
                        {v.stock} pcs
                      </span>
                    </div>
                  ))}
                </div>

                {isOwner && (
                  <div className="border-t border-slate-100 pt-2.5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditProductModal(product)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingProduct ? 'Edit Product' : 'Add New Clothing Product'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Classic Cotton Polo Shirt"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Code / SKU
                  </label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="e.g. TEE-101"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Price ({settings.currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low-Stock Alert Level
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
                    Product Photo (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 min-h-[44px] rounded-xl border border-dashed border-slate-300 px-3 flex items-center gap-2 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer">
                      <ImagePlus className="w-4 h-4 shrink-0" />
                      <span>{imageDataUrl ? 'Change Photo' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                    {imageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setImageDataUrl(undefined)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs text-red-600 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Fabric, fit, or supplier note"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>
              </div>

              {/* Variations Section */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Sizes, Colours & Stock
                    </h3>
                    <p className="text-xs text-slate-500">
                      Track separate stock quantities for each size and colour.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addVariationRow}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Size/Colour</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {variations.map((v) => (
                    <div
                      key={v.id}
                      className="grid grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                    >
                      <div className="col-span-4 sm:col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Size</label>
                        <input
                          type="text"
                          value={v.size}
                          onChange={(e) => updateVariationRow(v.id, 'size', e.target.value)}
                          placeholder="M, L, 32"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-4">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Colour</label>
                        <input
                          type="text"
                          value={v.color}
                          onChange={(e) => updateVariationRow(v.id, 'color', e.target.value)}
                          placeholder="Black, Blue"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Qty</label>
                        <input
                          type="number"
                          min="0"
                          value={v.stock}
                          onChange={(e) => updateVariationRow(v.id, 'stock', e.target.value)}
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono tabular-nums"
                        />
                      </div>
                      <div className="col-span-1 sm:col-span-2 flex justify-end pt-4">
                        <button
                          type="button"
                          disabled={variations.length <= 1}
                          onClick={() => removeVariationRow(v.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                          aria-label="Remove variation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name ?? ''}"? Past sales records will remain intact, but the product will be removed from your catalog.`}
        confirmLabel="Delete Product"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteProduct(deleteTarget.id, deleteTarget.name);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
