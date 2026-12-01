import React, { useState } from 'react';
import { Edit3, KeyRound, Lock, Plus, ShieldCheck, User, UserCheck, X } from 'lucide-react';
import {
  ADMIN_PRIVILEGES,
  AuditLog,
  MANAGER_PRIVILEGES,
  SELLER_PRIVILEGES,
  StaffMember,
  UserPrivileges,
  UserRole,
} from '../types/shop';
import { formatDateTime, generateId } from '../utils/format';

interface StaffViewProps {
  staff: StaffMember[];
  auditLogs: AuditLog[];
  currentUser: StaffMember;
  onSaveStaff: (member: StaffMember) => Promise<void>;
  onLogout: () => void;
}

const PRIVILEGE_LABELS: { key: keyof UserPrivileges; label: string; desc: string }[] = [
  { key: 'canSell', label: 'Sell Products (POS)', desc: 'Access checkout & record sales' },
  { key: 'canGiveDiscounts', label: 'Apply Discounts', desc: 'Give discounts during checkout' },
  { key: 'canProcessReturns', label: 'Customer Returns', desc: 'Process returned items into stock' },
  { key: 'canManageProducts', label: 'Manage Products & Categories', desc: 'Add, edit, or delete catalog items' },
  { key: 'canAdjustStock', label: 'Manage Inventory Stock', desc: 'Restock, adjust, mark damaged/missing' },
  { key: 'canViewAllSales', label: 'View All Staff Sales', desc: 'See sales made by other staff' },
  { key: 'canVoidSales', label: 'Void Completed Sales', desc: 'Reverse sales & restore stock' },
  { key: 'canViewReports', label: 'Reports & Day Closing', desc: 'View period reports & close day' },
  { key: 'canManageExpenses', label: 'Manage Expenses', desc: 'Record & delete shop expenses' },
  { key: 'canManageStaff', label: 'Manage Users & Privileges', desc: 'Create accounts & set permissions' },
  { key: 'canManageSettings', label: 'Settings, Export & Backup', desc: 'Change shop settings & restore data' },
];

export const StaffView: React.FC<StaffViewProps> = ({
  staff,
  auditLogs,
  currentUser,
  onSaveStaff,
  onLogout,
}) => {
  const canManageStaff = currentUser.privileges.canManageStaff;
  const [tab, setTab] = useState<'accounts' | 'audit'>('accounts');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('seller');
  const [privileges, setPrivileges] = useState<UserPrivileges>({ ...SELLER_PRIVILEGES });
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');

  const openNew = () => {
    setEditing(null);
    setName('');
    setUsername('');
    setPassword('');
    setRole('seller');
    setPrivileges({ ...SELLER_PRIVILEGES });
    setActive(true);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (member: StaffMember) => {
    setEditing(member);
    setName(member.name);
    setUsername(member.username);
    setPassword(member.password);
    setRole(member.role);
    setPrivileges({ ...member.privileges });
    setActive(member.active);
    setError('');
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'admin') {
      setPrivileges({ ...ADMIN_PRIVILEGES });
    } else if (nextRole === 'manager') {
      setPrivileges({ ...MANAGER_PRIVILEGES });
    } else {
      setPrivileges({ ...SELLER_PRIVILEGES });
    }
  };

  const togglePrivilege = (key: keyof UserPrivileges) => {
    setPrivileges((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '');
    if (!cleanName) {
      setError('Full name is required.');
      return;
    }
    if (!cleanUsername) {
      setError('Username is required.');
      return;
    }
    const duplicate = staff.find(
      (s) => s.username.toLowerCase() === cleanUsername && s.id !== editing?.id
    );
    if (duplicate) {
      setError(`Username "${cleanUsername}" is already taken.`);
      return;
    }
    if (role === 'admin' && password.trim().length < 4) {
      setError('Admin password must be at least 4 characters.');
      return;
    }

    const now = new Date().toISOString();
    await onSaveStaff({
      id: editing ? editing.id : generateId('usr'),
      name: cleanName,
      username: cleanUsername,
      password: password.trim(),
      role,
      privileges: role === 'admin' ? { ...ADMIN_PRIVILEGES } : privileges,
      active,
      createdAt: editing ? editing.createdAt : now,
      updatedAt: now,
    });
    setModalOpen(false);
  };

  const countPrivileges = (p: UserPrivileges) =>
    Object.values(p).filter(Boolean).length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Users & Privileges</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <strong>{currentUser.name}</strong> (@{currentUser.username}) ·{' '}
            {currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Sign Out
          </button>
          {canManageStaff && (
            <button
              type="button"
              onClick={openNew}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create User</span>
            </button>
          )}
        </div>
      </div>

      {canManageStaff && (
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('accounts')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'accounts' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            User Accounts ({staff.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'audit' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Activity Log ({auditLogs.length})
          </button>
        </div>
      )}

      {tab === 'accounts' ? (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-xs">
          {staff.map((member) => {
            const privCount = countPrivileges(member.privileges);
            return (
              <div
                key={member.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      member.role === 'admin'
                        ? 'bg-slate-900 text-white'
                        : member.role === 'manager'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {member.role === 'admin' ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : member.role === 'manager' ? (
                      <UserCheck className="w-5 h-5" />
                    ) : (
                      <User className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                      <span>{member.name}</span>
                      <span className="font-mono text-xs font-normal text-slate-500">
                        @{member.username}
                      </span>
                      {!member.active && (
                        <span className="text-xs font-semibold text-red-600">Inactive</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {member.role === 'admin'
                        ? 'Admin · Full Privileges (All 11)'
                        : `${member.role === 'manager' ? 'Manager' : 'Seller'} · ${privCount} of ${
                            PRIVILEGE_LABELS.length
                          } privileges enabled`}
                      {member.password ? ' · Password set' : ' · No password'}
                    </div>
                  </div>
                </div>

                {canManageStaff && (
                  <button
                    type="button"
                    onClick={() => openEdit(member)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit & Privileges</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-xs">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No activity recorded yet.</div>
          ) : (
            auditLogs.slice(0, 120).map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{log.action}</div>
                  <div className="text-xs text-slate-500">{log.details}</div>
                </div>
                <div className="text-xs text-slate-500 font-mono shrink-0">
                  {log.userName} · {formatDateTime(log.createdAt)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs sm:p-4">
          <div className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 p-6 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? `Edit User: ${editing.name}` : 'Create New User'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tariro Moyo"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Username (Login ID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. tariro"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role Preset</label>
                  <select
                    value={role}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    disabled={editing?.id === currentUser.id}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="seller">Seller / Cashier</option>
                    <option value="manager">Shop Manager</option>
                    <option value="admin">Admin (Full Control)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    <KeyRound className="w-3.5 h-3.5 inline mr-1" />
                    Password {role === 'admin' ? '(Min 4 chars)' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={role === 'admin' ? 'Enter password' : 'Set login password'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Granular Privileges */}
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">User Privileges</h4>
                    <p className="text-xs text-slate-500">
                      {role === 'admin'
                        ? 'Admin accounts always have all privileges.'
                        : 'Choose exactly what this user can see and do.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PRIVILEGE_LABELS.map((item) => {
                    const checked = role === 'admin' ? true : privileges[item.key];
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                          role === 'admin'
                            ? 'border-slate-200 bg-slate-50 opacity-75'
                            : checked
                            ? 'border-blue-600/40 bg-blue-50/50 cursor-pointer'
                            : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={role === 'admin'}
                          onChange={() => togglePrivilege(item.key)}
                          className="mt-0.5 w-4 h-4 rounded accent-blue-600 shrink-0"
                        />
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-500">{item.desc}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {editing && editing.id !== currentUser.id && (
                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600"
                  />
                  <span>Account active (user can sign in)</span>
                </label>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 inline mr-1.5" />
                  {editing ? 'Save User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
