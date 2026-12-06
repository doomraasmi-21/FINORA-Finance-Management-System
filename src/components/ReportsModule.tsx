import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { FeeMethod } from '../types/finance';
import { exportToCSV, formatINR, formatMonthLabel } from '../utils/formatters';

export const ReportsModule: React.FC = () => {
  const { clientProfitability, monthlySummaries } = useFinance();

  const [activeReport, setActiveReport] = useState<'client-profitability' | 'monthly-income-expense'>(
    'client-profitability'
  );

  // Filters for Report 1: Client-wise Revenue & Profitability
  const [feeModelFilter, setFeeModelFilter] = useState<'all' | FeeMethod>('all');
  const [clientFilterId, setClientFilterId] = useState<string>('all');
  const [onlyBilled, setOnlyBilled] = useState<boolean>(false);

  // Filters for Report 2: Monthly Income & Expense
  const availableMonths = useMemo(
    () => monthlySummaries.map((m) => m.monthKey),
    [monthlySummaries]
  );
  const [startMonth, setStartMonth] = useState<string>(availableMonths[0] ?? '2026-07');
  const [endMonth, setEndMonth] = useState<string>(
    availableMonths[availableMonths.length - 1] ?? '2026-12'
  );

  const filteredClientReport = useMemo(() => {
    return clientProfitability.filter((row) => {
      if (feeModelFilter !== 'all' && row.client.feeMethod !== feeModelFilter) return false;
      if (clientFilterId !== 'all' && row.client.id !== clientFilterId) return false;
      if (onlyBilled && row.invoicedRevenue === 0) return false;
      return true;
    });
  }, [clientProfitability, feeModelFilter, clientFilterId, onlyBilled]);

  const clientReportTotals = useMemo(() => {
    const placements = filteredClientReport.reduce((s, r) => s + r.placementsCount, 0);
    const invoiced = filteredClientReport.reduce((s, r) => s + r.invoicedRevenue, 0);
    const collected = filteredClientReport.reduce((s, r) => s + r.collectedAmount, 0);
    const outstanding = filteredClientReport.reduce((s, r) => s + r.outstandingBalance, 0);
    const costs = filteredClientReport.reduce((s, r) => s + r.allocatedCosts, 0);
    const profit = invoiced - costs;
    const margin = invoiced > 0 ? (profit / invoiced) * 100 : 0;
    return { placements, invoiced, collected, outstanding, costs, profit, margin };
  }, [filteredClientReport]);

  const filteredMonthlyReport = useMemo(() => {
    return monthlySummaries.filter((m) => {
      if (startMonth && m.monthKey < startMonth) return false;
      if (endMonth && m.monthKey > endMonth) return false;
      return true;
    });
  }, [monthlySummaries, startMonth, endMonth]);

  const monthlyTotals = useMemo(() => {
    const billed = filteredMonthlyReport.reduce((s, m) => s + m.billedRevenue, 0);
    const collected = filteredMonthlyReport.reduce((s, m) => s + m.collectedCash, 0);
    const expenses = filteredMonthlyReport.reduce((s, m) => s + m.operatingExpenses, 0);
    const netProfit = billed - expenses;
    const margin = billed > 0 ? (netProfit / billed) * 100 : 0;
    return { billed, collected, expenses, netProfit, margin };
  }, [filteredMonthlyReport]);

  const handleExportClientCSV = () => {
    const headers = [
      'Client Code',
      'Client Name',
      'Industry',
      'Fee Model',
      'Placements',
      'Confirmed Revenue (INR)',
      'Cash Collected (INR)',
      'Outstanding Accounts Receivable (INR)',
      'Allocated Direct Costs (INR)',
      'Client Contribution Profit (INR)',
      'Contribution Margin %',
    ];
    const rows = filteredClientReport.map((r) => [
      r.client.code,
      r.client.companyName,
      r.client.industry,
      r.client.feeMethod === 'fixed'
        ? `Fixed (INR ${r.client.agreedFeeValue})`
        : `Percentage (${r.client.agreedFeeValue}%)`,
      r.placementsCount,
      r.invoicedRevenue,
      r.collectedAmount,
      r.outstandingBalance,
      r.allocatedCosts,
      r.grossProfit,
      r.invoicedRevenue > 0 ? r.profitMarginPct.toFixed(2) : '0.00',
    ]);
    rows.push([
      'TOTAL',
      `${filteredClientReport.length} Clients`,
      '',
      '',
      clientReportTotals.placements,
      clientReportTotals.invoiced,
      clientReportTotals.collected,
      clientReportTotals.outstanding,
      clientReportTotals.costs,
      clientReportTotals.profit,
      clientReportTotals.margin.toFixed(2),
    ]);
    rows.push([]);
    rows.push([
      'Note',
      'Client Contribution Profit is calculated as confirmed placement revenue less direct costs allocated to the client. It excludes unallocated corporate overheads, interest, tax and other non-operating items.',
    ]);
    exportToCSV('finora_client_revenue_profitability_report.csv', headers, rows);
  };

  const handleExportMonthlyCSV = () => {
    const headers = [
      'Month',
      'Confirmed Invoices',
      'Billed Placement Revenue (INR)',
      'Cash Collected (INR)',
      'Expense Vouchers',
      'Operating Expenses (INR)',
      'Net Operating Profit (INR)',
      'Operating Margin (%)',
    ];
    const rows = filteredMonthlyReport.map((m) => [
      m.monthKey === '2026-12'
        ? `${formatMonthLabel(m.monthKey)} (Partial to 02 Dec 2026)`
        : formatMonthLabel(m.monthKey),
      m.invoiceCount,
      m.billedRevenue,
      m.collectedCash,
      m.expenseCount,
      m.operatingExpenses,
      m.netProfit,
      m.billedRevenue > 0 ? m.profitMarginPct.toFixed(2) : '0.00',
    ]);
    rows.push([
      'TOTAL',
      filteredMonthlyReport.reduce((s, m) => s + m.invoiceCount, 0),
      monthlyTotals.billed,
      monthlyTotals.collected,
      filteredMonthlyReport.reduce((s, m) => s + m.expenseCount, 0),
      monthlyTotals.expenses,
      monthlyTotals.netProfit,
      monthlyTotals.margin.toFixed(2),
    ]);
    exportToCSV('finora_monthly_income_expense_report.csv', headers, rows);
  };

  const maxMonthlyMetric = Math.max(
    100000,
    ...filteredMonthlyReport.map((m) =>
      Math.max(m.billedRevenue, m.operatingExpenses, Math.abs(m.netProfit))
    )
  );

  return (
    <div className="space-y-6">
      {/* Report Switcher & Export Header */}
      <div className="bg-white border border-slate-200 rounded-lg px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeReport === 'client-profitability'}
            onClick={() => setActiveReport('client-profitability')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap ${
              activeReport === 'client-profitability'
                ? 'bg-white text-[#0F2942] shadow-xs'
                : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            Report 1: Client-wise Revenue & Profitability
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeReport === 'monthly-income-expense'}
            onClick={() => setActiveReport('monthly-income-expense')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap ${
              activeReport === 'monthly-income-expense'
                ? 'bg-white text-[#0F2942] shadow-xs'
                : 'text-slate-600 hover:text-[#0F2942]'
            }`}
          >
            Report 2: Monthly Income & Expense Statement
          </button>
        </div>

        <button
          type="button"
          onClick={
            activeReport === 'client-profitability'
              ? handleExportClientCSV
              : handleExportMonthlyCSV
          }
          className="px-4 py-2 text-xs font-semibold bg-[#0D9488] text-white rounded-md hover:bg-[#0F766E] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* REPORT 1: Client-wise Revenue & Profitability */}
      {activeReport === 'client-profitability' && (
        <div className="space-y-5">
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="text-slate-500 font-medium mr-2">Client:</label>
                <select
                  value={clientFilterId}
                  onChange={(e) => setClientFilterId(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md"
                >
                  <option value="all">All Clients ({clientProfitability.length})</option>
                  {clientProfitability.map((r) => (
                    <option key={r.client.id} value={r.client.id}>
                      {r.client.companyName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-500 font-medium mr-2">Fee Agreement:</label>
                <select
                  value={feeModelFilter}
                  onChange={(e) => setFeeModelFilter(e.target.value as 'all' | FeeMethod)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md"
                >
                  <option value="all">All Fee Models</option>
                  <option value="fixed">Fixed Placement Fee</option>
                  <option value="percentage">Percentage of Annual CTC</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer ml-2">
                <input
                  type="checkbox"
                  checked={onlyBilled}
                  onChange={(e) => setOnlyBilled(e.target.checked)}
                  className="rounded border-slate-300 text-[#0D9488]"
                />
                Show only clients with confirmed revenue
              </label>
            </div>

            <div className="font-mono-num text-slate-500">
              Showing {filteredClientReport.length} accounts
            </div>
          </div>

          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Confirmed Revenue</p>
              <p className="mt-1 text-lg font-bold text-[#0F2942] font-mono-num">
                {formatINR(clientReportTotals.invoiced)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Cash Collected</p>
              <p className="mt-1 text-lg font-bold text-emerald-700 font-mono-num">
                {formatINR(clientReportTotals.collected)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Outstanding Accounts Receivable</p>
              <p className="mt-1 text-lg font-bold text-amber-700 font-mono-num">
                {formatINR(clientReportTotals.outstanding)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Allocated Direct Costs</p>
              <p className="mt-1 text-lg font-bold text-[#0F2942] font-mono-num">
                {formatINR(clientReportTotals.costs)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Client Contribution Profit</p>
              <p className="mt-1 text-lg font-bold text-[#0F766E] font-mono-num">
                {formatINR(clientReportTotals.profit)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Contribution Margin %</p>
              <p className="mt-1 text-lg font-bold text-[#0F2942] font-mono-num">
                {clientReportTotals.margin.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Report Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Client</th>
                  <th className="py-2.5 px-4">Agreement</th>
                  <th className="py-2.5 px-4 text-right">Placements</th>
                  <th className="py-2.5 px-4 text-right">Confirmed Revenue</th>
                  <th className="py-2.5 px-4 text-right">Cash Collected</th>
                  <th className="py-2.5 px-4 text-right">Outstanding Accounts Receivable</th>
                  <th className="py-2.5 px-4 text-right">Allocated Direct Costs</th>
                  <th className="py-2.5 px-4 text-right">Client Contribution Profit</th>
                  <th className="py-2.5 px-4 text-right">Contribution Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredClientReport.map((row) => (
                  <tr key={row.client.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{row.client.companyName}</div>
                      <div className="text-[11px] text-slate-500">
                        {row.client.code} · {row.client.industry}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {row.client.feeMethod === 'fixed'
                        ? `Fixed ${formatINR(row.client.agreedFeeValue)}`
                        : `${row.client.agreedFeeValue}% CTC`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num">{row.placementsCount}</td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                      {formatINR(row.invoicedRevenue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                      {formatINR(row.collectedAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-amber-700 whitespace-nowrap">
                      {formatINR(row.outstandingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {formatINR(row.allocatedCosts)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                        row.grossProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'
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
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-xs text-[#0F2942]">
                  <td className="py-3 px-4" colSpan={2}>
                    Report Totals ({filteredClientReport.length} Clients)
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {clientReportTotals.placements}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {formatINR(clientReportTotals.invoiced)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                    {formatINR(clientReportTotals.collected)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-amber-700">
                    {formatINR(clientReportTotals.outstanding)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {formatINR(clientReportTotals.costs)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-[#0F766E]">
                    {formatINR(clientReportTotals.profit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {clientReportTotals.margin.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 text-xs text-slate-600">
            Client Contribution Profit is calculated as confirmed placement revenue less direct costs allocated to the client. It excludes unallocated corporate overheads, interest, tax and other non-operating items.
          </div>
        </div>
      )}

      {/* REPORT 2: Monthly Income & Expense Statement */}
      {activeReport === 'monthly-income-expense' && (
        <div className="space-y-5">
          {/* Date Range Filter */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="text-slate-500 font-medium mr-2">From Month:</label>
                <select
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md font-mono-num"
                >
                  {availableMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatMonthLabel(mk)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-500 font-medium mr-2">To Month:</label>
                <select
                  value={endMonth}
                  onChange={(e) => setEndMonth(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-md font-mono-num"
                >
                  {availableMonths.map((mk) => (
                    <option key={mk} value={mk}>
                      {formatMonthLabel(mk)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="font-mono-num text-slate-500">
              {filteredMonthlyReport.length} fiscal periods
            </div>
          </div>

          {/* Native SVG Monthly Profitability Bar Chart */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#0F2942]">
                  Monthly Revenue, Cost & Operating Profit Comparison
                </h3>
                <p className="text-xs text-slate-500">
                  Accrual income statement trend across selected periods
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#0F2942] inline-block" />
                  Billed Revenue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-slate-400 inline-block" />
                  Operating Expenses
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#0D9488] inline-block" />
                  Net Operating Profit
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <svg viewBox="0 0 700 200" className="w-full h-48 select-none" role="img" aria-label="Monthly income and expense comparison chart">
                {[0, 0.5, 1].map((r, i) => {
                  const y = 165 - r * 135;
                  return (
                    <g key={i}>
                      <line x1="58" y1={y} x2="685" y2={y} stroke="#E2E8F0" strokeDasharray={r === 0 ? undefined : '3 3'} />
                      <text x="50" y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]" style={{ fontFamily: 'IBM Plex Mono, monospace' }}>
                        ₹{((maxMonthlyMetric * r) / 100000).toFixed(1)}L
                      </text>
                    </g>
                  );
                })}
                {filteredMonthlyReport.map((m, idx) => {
                  const groupW = 620 / Math.max(1, filteredMonthlyReport.length);
                  const cx = 64 + idx * groupW + groupW / 2;
                  const w = 15;
                  const hRev = (m.billedRevenue / maxMonthlyMetric) * 135;
                  const hExp = (m.operatingExpenses / maxMonthlyMetric) * 135;
                  const hNet = (Math.max(0, m.netProfit) / maxMonthlyMetric) * 135;
                  return (
                    <g key={m.monthKey}>
                      <rect x={cx - w * 1.6} y={165 - hRev} width={w} height={Math.max(2, hRev)} rx={2} fill="#0F2942" />
                      <rect x={cx - w * 0.5} y={165 - hExp} width={w} height={Math.max(2, hExp)} rx={2} fill="#94A3B8" />
                      <rect x={cx + w * 0.6} y={165 - hNet} width={w} height={Math.max(2, hNet)} rx={2} fill="#0D9488" />
                      <text x={cx} y={186} textAnchor="middle" className="fill-slate-600 text-[11px]">
                        {m.monthKey === '2026-12'
                          ? `${formatMonthLabel(m.monthKey)} (Partial)`
                          : formatMonthLabel(m.monthKey)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
              <p>
                December 2026 is a partial period as of 02 December 2026. Figures reflect transactions recorded up to the simulated date.
              </p>
              <p>
                Operating profit is calculated as billed revenue less recorded operating expenses. Interest, tax and other non-operating items are not included.
              </p>
            </div>
          </div>

          {/* Monthly Income & Expense Statement Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Fiscal Month</th>
                  <th className="py-2.5 px-4 text-right">Confirmed Invoices</th>
                  <th className="py-2.5 px-4 text-right">Billed Revenue</th>
                  <th className="py-2.5 px-4 text-right">Cash Collected</th>
                  <th className="py-2.5 px-4 text-right">Expense Vouchers</th>
                  <th className="py-2.5 px-4 text-right">Operating Expenses</th>
                  <th className="py-2.5 px-4 text-right">Net Operating Profit</th>
                  <th className="py-2.5 px-4 text-right">Operating Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMonthlyReport.map((m) => (
                  <tr key={m.monthKey} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-[#0F2942] whitespace-nowrap">
                      <span>{formatMonthLabel(m.monthKey)}</span>
                      {m.monthKey === '2026-12' && (
                        <span className="ml-1.5 font-normal text-[11px] text-slate-500">
                          · Partial (to 02 Dec)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                      {m.invoiceCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                      {formatINR(m.billedRevenue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                      {formatINR(m.collectedCash)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-600">
                      {m.expenseCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {formatINR(m.operatingExpenses)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-bold whitespace-nowrap ${
                        m.netProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'
                      }`}
                    >
                      {formatINR(m.netProfit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F2942] whitespace-nowrap">
                      {m.billedRevenue > 0 ? `${m.profitMarginPct.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-xs text-[#0F2942]">
                  <td className="py-3 px-4">Period Totals</td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {filteredMonthlyReport.reduce((s, m) => s + m.invoiceCount, 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {formatINR(monthlyTotals.billed)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-emerald-700">
                    {formatINR(monthlyTotals.collected)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {filteredMonthlyReport.reduce((s, m) => s + m.expenseCount, 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {formatINR(monthlyTotals.expenses)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono-num ${
                      monthlyTotals.netProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'
                    }`}
                  >
                    {formatINR(monthlyTotals.netProfit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {monthlyTotals.margin.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
