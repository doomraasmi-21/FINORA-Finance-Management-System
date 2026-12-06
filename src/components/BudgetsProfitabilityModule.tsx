import React, { useState } from 'react';
import { Edit3, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { DepartmentBudget } from '../types/finance';
import { formatINR } from '../utils/formatters';

export const BudgetsProfitabilityModule: React.FC = () => {
  const { budgetComparisons, clientProfitability, updateBudget } = useFinance();

  const [editingBudget, setEditingBudget] = useState<DepartmentBudget | null>(null);
  const [budgetInput, setBudgetInput] = useState({
    allocatedBudget: 0,
    owner: '',
    notes: '',
  });
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const totalBudget = budgetComparisons.reduce((s, b) => s + b.budget.allocatedBudget, 0);
  const totalActual = budgetComparisons.reduce((s, b) => s + b.actualExpense, 0);
  const totalVariance = totalBudget - totalActual;
  const overallUtilPct = totalBudget > 0 ? (totalActual / totalBudget) * 100 : 0;

  const totalClientRevenue = clientProfitability.reduce((s, c) => s + c.invoicedRevenue, 0);
  const totalAllocatedClientCost = clientProfitability.reduce((s, c) => s + c.allocatedCosts, 0);
  const totalClientProfit = totalClientRevenue - totalAllocatedClientCost;

  const openEditBudget = (budget: DepartmentBudget) => {
    setEditingBudget(budget);
    setBudgetInput({
      allocatedBudget: budget.allocatedBudget,
      owner: budget.owner,
      notes: budget.notes,
    });
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudget) return;
    if (budgetInput.allocatedBudget <= 0) return;
    updateBudget(editingBudget.id, {
      allocatedBudget: Math.round(budgetInput.allocatedBudget),
      owner: budgetInput.owner.trim(),
      notes: budgetInput.notes.trim(),
    });
    setBannerMessage(`Updated H2 2026 budget allocation for ${editingBudget.department}.`);
    setEditingBudget(null);
  };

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

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Total Department Budget</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {formatINR(totalBudget)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across 5 recruitment cost centers</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Actual Expenditure</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {formatINR(totalActual)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono-num">
            Overall utilization: {overallUtilPct.toFixed(1)}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Net Budget Variance</p>
          <p
            className={`mt-1.5 text-xl font-bold font-mono-num ${
              totalVariance >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {totalVariance >= 0 ? '+' : ''}
            {formatINR(totalVariance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {totalVariance >= 0 ? 'Favorable (under ceiling)' : 'Unfavorable (over budget)'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Client Direct Margin</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F766E] font-mono-num">
            {formatINR(totalClientProfit)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            On {formatINR(totalClientRevenue)} billed client revenue
          </p>
        </div>
      </div>

      {/* Section 1: Department Budget vs Actual Table & Utilization Bars */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Department Budget vs. Actual Cost Control
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time comparison of allocated H2 2026 cost center budgets against posted operating expenses
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Department & Owner</th>
                <th className="py-2.5 px-4">Period</th>
                <th className="py-2.5 px-4 text-right">Budget</th>
                <th className="py-2.5 px-4 text-right">Actual Spend</th>
                <th className="py-2.5 px-4 text-right">Variance</th>
                <th className="py-2.5 px-4 w-48">Utilization</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {budgetComparisons.map(({ budget, actualExpense, variance, utilizationPct }) => {
                const isOver = variance < 0;
                return (
                  <tr key={budget.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{budget.department}</div>
                      <div className="text-[11px] text-slate-500">Owner: {budget.owner}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {budget.fiscalPeriod}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                      {formatINR(budget.allocatedBudget)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-800 whitespace-nowrap">
                      {formatINR(actualExpense)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-semibold whitespace-nowrap ${
                        isOver ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {variance >= 0 ? '+' : ''}
                      {formatINR(variance)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-sm overflow-hidden">
                          <div
                            className={`h-full ${
                              isOver
                                ? 'bg-red-600'
                                : utilizationPct > 85
                                ? 'bg-amber-500'
                                : 'bg-[#0D9488]'
                            }`}
                            style={{ width: `${Math.min(100, utilizationPct)}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[11px] text-slate-600 w-12 text-right">
                          {utilizationPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditBudget(budget)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#0F2942] border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Adjust
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-xs text-[#0F2942]">
                <td className="py-3 px-4" colSpan={2}>
                  Total All Cost Centers
                </td>
                <td className="py-3 px-4 text-right font-mono-num">{formatINR(totalBudget)}</td>
                <td className="py-3 px-4 text-right font-mono-num">{formatINR(totalActual)}</td>
                <td
                  className={`py-3 px-4 text-right font-mono-num ${
                    totalVariance >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {totalVariance >= 0 ? '+' : ''}
                  {formatINR(totalVariance)}
                </td>
                <td className="py-3 px-4 font-mono-num text-right" colSpan={2}>
                  {overallUtilPct.toFixed(1)}% utilized
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Section 2: Client-wise Revenue, Cost & Profit Margin */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Client-wise Revenue, Direct Cost & Margin Analysis
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Compares confirmed placement revenue against direct expenses allocated to each client account
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Client Account</th>
                <th className="py-2.5 px-4">Fee Model</th>
                <th className="py-2.5 px-4 text-right">Placements</th>
                <th className="py-2.5 px-4 text-right">Confirmed Revenue</th>
                <th className="py-2.5 px-4 text-right">Allocated Costs</th>
                <th className="py-2.5 px-4 text-right">Client Profit</th>
                <th className="py-2.5 px-4 text-right">Profit Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {clientProfitability.map((row) => (
                <tr key={row.client.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#0F2942]">{row.client.companyName}</div>
                    <div className="text-[11px] text-slate-500">
                      {row.client.code} · {row.client.industry}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {row.client.feeMethod === 'fixed'
                      ? `Fixed (${formatINR(row.client.agreedFeeValue)})`
                      : `${row.client.agreedFeeValue}% CTC`}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-700">
                    {row.placementsCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                    {formatINR(row.invoicedRevenue)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-600 whitespace-nowrap">
                    {formatINR(row.allocatedCosts)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                      row.grossProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatINR(row.grossProfit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F2942] whitespace-nowrap">
                    {row.invoicedRevenue > 0 ? `${row.profitMarginPct.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Budget Modal */}
      {editingBudget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                Adjust Budget: {editingBudget.department}
              </h3>
              <button type="button" onClick={() => setEditingBudget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBudget} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Allocated Budget (INR) *
                </label>
                <input
                  type="number"
                  min="1000"
                  step="5000"
                  required
                  value={budgetInput.allocatedBudget}
                  onChange={(e) =>
                    setBudgetInput({ ...budgetInput, allocatedBudget: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cost Center Owner</label>
                <input
                  type="text"
                  required
                  value={budgetInput.owner}
                  onChange={(e) => setBudgetInput({ ...budgetInput, owner: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Budget Notes</label>
                <input
                  type="text"
                  value={budgetInput.notes}
                  onChange={(e) => setBudgetInput({ ...budgetInput, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setEditingBudget(null)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-semibold rounded-md hover:bg-[#163A5C]">
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
