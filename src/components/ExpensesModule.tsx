import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { DepartmentName, ExpenseCategory, ExpenseRecord } from '../types/finance';
import { formatDateDisplay, formatINR, SIMULATION_REFERENCE_DATE } from '../utils/formatters';

const CATEGORIES: ExpenseCategory[] = [
  'Recruitment Advertising',
  'Job Portals',
  'Salaries',
  'Administration',
  'Other Operating Costs',
];

const DEPARTMENTS: DepartmentName[] = [
  'IT & Tech Recruitment',
  'Executive Search',
  'BFSI & Finance Hiring',
  'Operations & Delivery',
  'Corporate Administration',
];

export const ExpensesModule: React.FC = () => {
  const { state, addExpense, updateExpense, deleteExpense } = useFinance();

  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');
  const [deptFilter, setDeptFilter] = useState<'All' | DepartmentName>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [form, setForm] = useState({
    date: SIMULATION_REFERENCE_DATE,
    category: 'Recruitment Advertising' as ExpenseCategory,
    department: 'IT & Tech Recruitment' as DepartmentName,
    vendorOrPayee: '',
    description: '',
    amount: 0,
    allocatedClientId: '',
    allocatedPlacementId: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(state.clients.map((c) => [c.id, c])), [state.clients]);
  const placementMap = useMemo(
    () => new Map(state.placements.map((p) => [p.id, p])),
    [state.placements]
  );

  const categoryTotals = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      'Recruitment Advertising': 0,
      'Job Portals': 0,
      Salaries: 0,
      Administration: 0,
      'Other Operating Costs': 0,
    };
    state.expenses.forEach((e) => {
      map[e.category] += e.amount;
    });
    return map;
  }, [state.expenses]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...state.expenses]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((exp) => {
        if (categoryFilter !== 'All' && exp.category !== categoryFilter) return false;
        if (deptFilter !== 'All' && exp.department !== deptFilter) return false;
        if (q) {
          const clientName = exp.allocatedClientId
            ? clientMap.get(exp.allocatedClientId)?.companyName.toLowerCase() ?? ''
            : '';
          return (
            exp.description.toLowerCase().includes(q) ||
            exp.vendorOrPayee.toLowerCase().includes(q) ||
            exp.expenseCode.toLowerCase().includes(q) ||
            clientName.includes(q)
          );
        }
        return true;
      });
  }, [state.expenses, categoryFilter, deptFilter, searchQuery, clientMap]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0),
    [filteredExpenses]
  );

  const openAddModal = () => {
    setEditingExpense(null);
    setForm({
      date: SIMULATION_REFERENCE_DATE,
      category: 'Recruitment Advertising',
      department: 'IT & Tech Recruitment',
      vendorOrPayee: '',
      description: '',
      amount: 0,
      allocatedClientId: '',
      allocatedPlacementId: '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setForm({
      date: exp.date,
      category: exp.category,
      department: exp.department,
      vendorOrPayee: exp.vendorOrPayee,
      description: exp.description,
      amount: exp.amount,
      allocatedClientId: exp.allocatedClientId ?? '',
      allocatedPlacementId: exp.allocatedPlacementId ?? '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vendorOrPayee.trim() || !form.description.trim()) {
      setFormError('Vendor/Payee and description are required.');
      return;
    }
    if (form.amount <= 0) {
      setFormError('Amount must be greater than ₹0.');
      return;
    }

    const payload = {
      date: form.date,
      category: form.category,
      department: form.department,
      vendorOrPayee: form.vendorOrPayee.trim(),
      description: form.description.trim(),
      amount: Math.round(form.amount),
      allocatedClientId: form.allocatedClientId || undefined,
      allocatedPlacementId: form.allocatedPlacementId || undefined,
    };

    if (editingExpense) {
      updateExpense(editingExpense.id, payload);
      setBannerMessage(`Updated expense voucher ${editingExpense.expenseCode}.`);
    } else {
      const created = addExpense(payload);
      setBannerMessage(`Posted expense voucher ${created.expenseCode} for ${formatINR(created.amount)}.`);
    }
    setShowModal(false);
  };

  const availablePlacementsForSelectedClient = useMemo(() => {
    if (!form.allocatedClientId) return state.placements;
    return state.placements.filter((p) => p.clientId === form.allocatedClientId);
  }, [state.placements, form.allocatedClientId]);

  const totalAllExpenses = state.expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-6">
      {bannerMessage && (
        <div className="bg-white border border-teal-300 rounded-lg px-4 py-3 flex items-center justify-between gap-4 text-xs text-[#0F2942]">
          <span className="font-medium">{bannerMessage}</span>
          <button type="button" onClick={() => setBannerMessage(null)} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Category Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {CATEGORIES.map((cat) => {
          const val = categoryTotals[cat];
          const pct = totalAllExpenses > 0 ? (val / totalAllExpenses) * 100 : 0;
          return (
            <div key={cat} className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs font-medium text-slate-500 truncate" title={cat}>
                {cat}
              </p>
              <p className="mt-1.5 text-lg font-bold text-[#0F2942] font-mono-num">
                {formatINR(val)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono-num">
                {pct.toFixed(1)}% of total spend
              </p>
            </div>
          );
        })}
      </div>

      {/* Expense Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Operating Expense & Cost Allocation Ledger
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredExpenses.length} vouchers totaling{' '}
              <span className="font-mono-num font-semibold text-[#0F2942]">
                {formatINR(filteredTotal)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search payee, description, client..."
              className="w-52 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | ExpenseCategory)}
              aria-label="Filter by expense category"
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as 'All' | DepartmentName)}
              aria-label="Filter by department"
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Expense
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Voucher & Date</th>
                <th className="py-2.5 px-4">Category & Dept</th>
                <th className="py-2.5 px-4">Vendor / Payee</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4">Cost Allocation</th>
                <th className="py-2.5 px-4 text-right">Amount (INR)</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredExpenses.map((exp) => {
                const allocClient = exp.allocatedClientId
                  ? clientMap.get(exp.allocatedClientId)
                  : undefined;
                const allocPlacement = exp.allocatedPlacementId
                  ? placementMap.get(exp.allocatedPlacementId)
                  : undefined;

                return (
                  <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono-num whitespace-nowrap">
                      <div className="font-semibold text-[#0F2942]">{exp.expenseCode}</div>
                      <div className="text-[11px] text-slate-500">{formatDateDisplay(exp.date)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0F2942]">{exp.category}</div>
                      <div className="text-[11px] text-slate-500">{exp.department}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">{exp.vendorOrPayee}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs">{exp.description}</td>
                    <td className="py-3 px-4 text-[11px]">
                      {allocClient ? (
                        <div>
                          <span className="font-medium text-[#0F766E]">{allocClient.companyName}</span>
                          {allocPlacement && (
                            <div className="font-mono-num text-slate-500">
                              {allocPlacement.placementCode}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Corporate Overhead</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2942] whitespace-nowrap">
                      {formatINR(exp.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(exp)}
                          className="p-1.5 text-slate-500 hover:text-[#0F2942] border border-slate-200 rounded-md"
                          aria-label={`Edit ${exp.expenseCode}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteExpense(exp.id);
                            setBannerMessage(`Removed expense voucher ${exp.expenseCode}.`);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded-md"
                          aria-label={`Delete ${exp.expenseCode}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    No expense transactions match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                {editingExpense ? `Edit Expense (${editingExpense.expenseCode})` : 'Record Operating Expense'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Transaction Date *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expense Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department *</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value as DepartmentName })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor / Payee *</label>
                  <input
                    type="text"
                    required
                    value={form.vendorOrPayee}
                    onChange={(e) => setForm({ ...form, vendorOrPayee: e.target.value })}
                    placeholder="e.g., LinkedIn India / Payroll"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.amount || ''}
                    onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Expense Description *</label>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Purpose and cost center details"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <p className="font-semibold text-[#0F2942]">
                  Direct Cost Allocation (Optional — Links to Client Profitability)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Allocate to Client</label>
                    <select
                      value={form.allocatedClientId}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          allocatedClientId: e.target.value,
                          allocatedPlacementId: '',
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                    >
                      <option value="">Unallocated (Corporate Overhead)</option>
                      {state.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.companyName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Allocate to Placement</label>
                    <select
                      value={form.allocatedPlacementId}
                      onChange={(e) => {
                        const plcId = e.target.value;
                        const plc = placementMap.get(plcId);
                        setForm({
                          ...form,
                          allocatedPlacementId: plcId,
                          allocatedClientId: plc ? plc.clientId : form.allocatedClientId,
                        });
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                    >
                      <option value="">None (Client-level or General)</option>
                      {availablePlacementsForSelectedClient.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.placementCode} — {p.candidateName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-semibold rounded-md hover:bg-[#163A5C]">
                  {editingExpense ? 'Save Changes' : 'Post Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
