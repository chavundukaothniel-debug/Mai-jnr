import React, { useState } from 'react';
import { Edit3, FolderKanban, Plus, Trash2 } from 'lucide-react';
import { Category, Product, StaffMember } from '../types/shop';
import { generateId } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface CategoriesViewProps {
  categories: Category[];
  products: Product[];
  currentUser: StaffMember;
  onSaveCategory: (category: Category) => Promise<void>;
  onDeleteCategory: (id: string, name: string) => Promise<void>;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  products,
  currentUser,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const isOwner =
    currentUser.role === 'admin' || currentUser.privileges.canManageProducts;
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [error, setError] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('That category already exists.');
      return;
    }
    setError('');
    const now = new Date().toISOString();
    await onSaveCategory({
      id: generateId('cat'),
      name: trimmed,
      sortOrder: categories.length + 1,
      createdAt: now,
      updatedAt: now,
    });
    setNewName('');
  };

  const handleRename = async (cat: Category) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    await onSaveCategory({
      ...cat,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Clothing Categories</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Organize your POS grid with clear clothing sections.
        </p>
      </div>

      {isOwner && (
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setError('');
            }}
            placeholder="New category name (e.g. Hoodies, Sportswear)"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
          />
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </form>
      )}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}

      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
        {categories.map((cat) => {
          const count = products.filter((p) => p.categoryId === cat.id).length;
          const isEditing = editingId === cat.id;

          return (
            <div
              key={cat.id}
              className="px-4 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <FolderKanban className="w-4 h-4" />
                </div>
                {isEditing ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      className="flex-1 min-h-[38px] rounded-lg border border-slate-300 px-3 text-sm"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleRename(cat)}
                      className="min-h-[38px] px-3 rounded-lg bg-blue-600 text-xs font-medium text-white cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{cat.name}</div>
                    <div className="text-xs text-slate-500">
                      {count} {count === 1 ? 'product' : 'products'}
                    </div>
                  </div>
                )}
              </div>

              {isOwner && !isEditing && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(cat.id);
                      setEditingName(cat.name);
                    }}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    aria-label={`Rename ${cat.name}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    aria-label={`Delete ${cat.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={`Delete "${deleteTarget?.name ?? ''}"? Any products in this category will remain saved but will need a category reassigned.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteCategory(deleteTarget.id, deleteTarget.name);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
