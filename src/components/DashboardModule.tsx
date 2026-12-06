import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, ArrowDownRight, Info } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { ModuleId } from '../types/finance';
import { formatCompactINR, formatDateDisplay, formatINR, formatMonthLabel } from '../utils/formatters';
import { StatusText } from './StatusText';

interface DashboardModuleProps {
  onNavigate: (module: ModuleId) => void;
}

interface TransactionFeedItem {
  id: string;
  date: string;
  docNumber: string;
  type: 'AR Invoice' | 'Client Receipt' | 'Operating Expense' | 'Vendor Payment';
  counterparty: string;
  detail: string;
  amount: number;
  direction: 'inflow' | 'outflow' | 'accrual';
  statusLabel: string;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({ onNavigate }) => {
  const { state, metrics, monthlySummaries, clientProfitability } = useFinance();
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [txFilter, setTxFilter] = useState<'all' | 'inflow' | 'outflow'>('all');

  const clientMap = useMemo(
    () => new Map(state.clients.map((c) => [c.id, c])),
    [state.clients]
  );

  // Build unified recent financial transactions ledger
  const recentTransactions = useMemo<TransactionFeedItem[]>(() => {
    const items: TransactionFeedItem[] = [];

    state.receivables.forEach((inv) => {
      const clientName = clientMap.get(inv.clientId)?.companyName ?? 'Client';
      items.push({
        id: `tx-inv-${inv.id}`,
        date: inv.invoiceDate,
        docNumber: inv.invoiceNumber,
        type: 'AR Invoice',
        counterparty: clientName,
        detail: inv.status === 'Draft' ? 'Draft placement billing (unposted)' : 'Confirmed placement receivable',
        amount: inv.amount,
        direction: 'accrual',
        statusLabel: inv.status,
      });

      inv.payments.forEach((p) => {
        items.push({
          id: `tx-pay-${p.id}`,
          date: p.date,
          docNumber: p.referenceNumber,
          type: 'Client Receipt',
          counterparty: clientName,
          detail: `Payment against ${inv.invoiceNumber} (${p.method})`,
          amount: p.amount,
          direction: 'inflow',
          statusLabel: 'Cleared',
        });
      });
    });

    state.expenses.forEach((exp) => {
      items.push({
        id: `tx-exp-${exp.id}`,
        date: exp.date,
        docNumber: exp.expenseCode,
        type: 'Operating Expense',
        counterparty: exp.vendorOrPayee,
        detail: `${exp.category} · ${exp.department}`,
        amount: exp.amount,
        direction: 'outflow',
        statusLabel: 'Posted',
      });
    });

    const sorted = items.sort((a, b) => b.date.localeCompare(a.date));
    if (txFilter === 'inflow') return sorted.filter((i) => i.direction === 'inflow' || i.direction === 'accrual').slice(0, 10);
    if (txFilter === 'outflow') return sorted.filter((i) => i.direction === 'outflow').slice(0, 10);
    return sorted.slice(0, 10);
  }, [state.receivables, state.expenses, clientMap, txFilter]);

  // Chart calculations (Native SVG)
  const chartData = monthlySummaries.slice(-6);
  const maxChartValue = Math.max(
    100000,
    ...chartData.map((d) => Math.max(d.billedRevenue, d.operatingExpenses))
  );
  const activeMonth =
    chartData.find((d) => d.monthKey === hoveredMonth) ?? chartData[chartData.length - 1];

  // Receivables status distribution
  const confirmedInvoices = state.receivables.filter((i) => i.status !== 'Draft');
  const paidCount = confirmedInvoices.filter((i) => i.status === 'Paid').length;
  const partialCount = confirmedInvoices.filter((i) => i.status === 'Partially Paid').length;
  const pendingCount = confirmedInvoices.filter(
    (i) => i.status === 'Pending' || i.status === 'Unpaid'
  ).length;
  const overdueCount = confirmedInvoices.filter((i) => i.status === 'Overdue').length;
  const totalConfirmedCount = Math.max(1, confirmedInvoices.length);

  const collectionRate =
    metrics.totalPlacementRevenue > 0
      ? (metrics.totalCollectedCash / metrics.totalPlacementRevenue) * 100
      : 0;

  const totalClientContributionProfit = useMemo(
    () => clientProfitability.reduce((sum, r) => sum + r.grossProfit, 0),
    [clientProfitability]
  );

  return (
    <div className="space-y-6">
      {/* Primary KPI Grid: 4 core financial performance cards + 3 receivables/invoice cards */}
      <section aria-label="Key Financial Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Billed Revenue</p>
            <span
              title="Confirmed placement invoices billed (accrual basis, excluding unconfirmed drafts). Distinct from Cash Collected."
              className="text-slate-400 hover:text-[#0F2942] cursor-help"
              aria-label="Confirmed placement invoices billed, distinct from cash collected"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0F2942] font-mono-num tracking-tight">
            {formatINR(metrics.totalPlacementRevenue)}
          </p>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <div>{confirmedInvoices.length} confirmed invoices billed (not all collected)</div>
            <div className="font-mono-num text-emerald-700 font-medium">
              Cash Collected: {formatINR(metrics.totalCollectedCash)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Operating Expenses</p>
            <span
              title="Total recorded operating expenses across direct client-allocated costs and corporate overheads (Jul–02 Dec 2026)."
              className="text-slate-400 hover:text-[#0F2942] cursor-help"
              aria-label="Total recorded operating expenses across direct and overhead costs"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#0F2942] font-mono-num tracking-tight">
            {formatINR(metrics.totalOperatingExpenses)}
          </p>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <div>{state.expenses.length} posted cost vouchers (Jul–02 Dec 2026)</div>
            <div>AP balance due: {formatCompactINR(metrics.totalPayablesOutstanding)}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Net Operating Profit</p>
            <span
              title={`Billed revenue less all recorded operating expenses (excludes interest & tax; reconciles with Report 2). Client Contribution Profit before unallocated corporate overheads is ${formatINR(totalClientContributionProfit)} in Report 1.`}
              className="text-slate-400 hover:text-[#0F2942] cursor-help"
              aria-label="Billed revenue less recorded operating expenses"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono-num tracking-tight ${
              metrics.operatingProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'
            }`}
          >
            {formatINR(metrics.operatingProfit)}
          </p>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <div>Billed revenue less operating expenses (Report 2)</div>
            <div className="text-[11px] text-slate-400">
              Client Contribution Profit (direct only): {formatINR(totalClientContributionProfit)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Operating Margin</p>
            <span
              title="Net Operating Profit divided by Billed Revenue (reconciles with Report 2). Cash realization is Cash Collected divided by Billed Revenue."
              className="text-slate-400 hover:text-[#0F2942] cursor-help"
              aria-label="Net operating profit divided by billed revenue"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono-num tracking-tight ${
              metrics.profitMarginPct >= 0 ? 'text-[#0F2942]' : 'text-red-700'
            }`}
          >
            {metrics.profitMarginPct.toFixed(1)}%
          </p>
          <div className="mt-2 text-xs text-slate-500 space-y-0.5">
            <div>Net Operating Profit ÷ Billed Revenue</div>
            <div>Cash collection rate: {collectionRate.toFixed(1)}%</div>
          </div>
        </div>
      </section>

      {/* Secondary Receivables & Invoice Status Row */}
      <section aria-label="Accounts Receivable Summary" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Outstanding Accounts Receivable</p>
            <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
              {formatINR(metrics.outstandingReceivables)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Unpaid billed revenue · {formatINR(metrics.overdueInvoicesRemaining)} overdue
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('receivables-payables')}
            className="text-xs font-semibold text-[#0D9488] hover:text-[#0F766E] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            Manage AR <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Paid Invoices</p>
            <p className="mt-1.5 text-xl font-bold text-emerald-700 font-mono-num">
              {metrics.paidInvoicesCount} <span className="text-sm font-medium text-slate-500">({formatINR(metrics.paidInvoicesAmount)})</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Fully settled client invoices</p>
          </div>
          <StatusText status="Paid" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pending & Overdue Invoices</p>
            <p className="mt-1.5 text-xl font-bold text-amber-700 font-mono-num">
              {metrics.pendingInvoicesCount} <span className="text-sm font-medium text-slate-500">({formatINR(metrics.pendingInvoicesRemaining)})</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {metrics.overdueInvoicesCount} overdue · {metrics.draftInvoicesCount} draft unposted
            </p>
          </div>
          <StatusText status={metrics.overdueInvoicesCount > 0 ? 'Overdue' : 'Pending'} />
        </div>
      </section>

      {/* Main Analytics Split: Monthly Revenue & Expense SVG Chart + Receivables Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Monthly Revenue & Expense Bar Chart (2 cols) */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F2942]">
                Monthly Billed Revenue vs. Operating Expenses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Accrual comparison across confirmed invoices and posted cost vouchers (Jul–02 Dec 2026)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#0F2942] inline-block" />
                Billed Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#0D9488] inline-block" />
                Operating Expenses
              </span>
            </div>
          </div>

          {/* Interactive SVG Chart */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 680 230"
              className="w-full h-56 select-none"
              role="img"
              aria-label="Monthly placement revenue and operating expenses bar chart"
            >
              {/* Horizontal Gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 190 - ratio * 155;
                const val = Math.round(maxChartValue * ratio);
                return (
                  <g key={idx}>
                    <line
                      x1="62"
                      y1={y}
                      x2="665"
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      strokeWidth="1"
                    />
                    <text
                      x="54"
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px]"
                      style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                    >
                      {val === 0 ? '₹0' : `₹${(val / 100000).toFixed(1)}L`}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {chartData.map((d, idx) => {
                const groupWidth = 600 / Math.max(1, chartData.length);
                const centerX = 68 + idx * groupWidth + groupWidth / 2;
                const barWidth = 22;
                const revHeight = (d.billedRevenue / maxChartValue) * 155;
                const expHeight = (d.operatingExpenses / maxChartValue) * 155;
                const isHovered = activeMonth?.monthKey === d.monthKey;

                return (
                  <g
                    key={d.monthKey}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredMonth(d.monthKey)}
                    onMouseLeave={() => setHoveredMonth(null)}
                  >
                    <rect
                      x={centerX - groupWidth / 2 + 4}
                      y={24}
                      width={groupWidth - 8}
                      height={176}
                      rx={4}
                      fill={isHovered ? '#F1F5F9' : 'transparent'}
                    />
                    {/* Revenue bar */}
                    <rect
                      x={centerX - barWidth - 3}
                      y={190 - revHeight}
                      width={barWidth}
                      height={Math.max(2, revHeight)}
                      rx={2}
                      fill="#0F2942"
                    />
                    {/* Expense bar */}
                    <rect
                      x={centerX + 3}
                      y={190 - expHeight}
                      width={barWidth}
                      height={Math.max(2, expHeight)}
                      rx={2}
                      fill="#0D9488"
                    />
                    <text
                      x={centerX}
                      y={212}
                      textAnchor="middle"
                      className={`text-[11px] ${isHovered ? 'fill-[#0F2942] font-semibold' : 'fill-slate-500'}`}
                    >
                      {d.monthKey === '2026-12'
                        ? `${formatMonthLabel(d.monthKey)} (Partial)`
                        : formatMonthLabel(d.monthKey)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected Month Readout Strip */}
          {activeMonth && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="font-semibold text-[#0F2942]">
                  {activeMonth.monthKey === '2026-12'
                    ? `${formatMonthLabel(activeMonth.monthKey)} (Partial to 02 Dec 2026) Snapshot`
                    : `${formatMonthLabel(activeMonth.monthKey)} Snapshot`}
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono-num">
                  <span className="text-slate-600">
                    Billed Revenue: <strong className="text-[#0F2942]">{formatINR(activeMonth.billedRevenue)}</strong>
                  </span>
                  <span className="text-slate-600">
                    Cash Collected: <strong className="text-emerald-700">{formatINR(activeMonth.collectedCash)}</strong>
                  </span>
                  <span className="text-slate-600">
                    Operating Expenses: <strong className="text-[#0F766E]">{formatINR(activeMonth.operatingExpenses)}</strong>
                  </span>
                  <span className="text-slate-600">
                    Net Operating Profit:{' '}
                    <strong className={activeMonth.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                      {formatINR(activeMonth.netProfit)}
                    </strong>
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                December 2026 is a partial period as of 02 December 2026. Figures reflect transactions recorded up to the simulated date and reconcile with Reports 1 & 2.
              </p>
            </div>
          )}
        </div>

        {/* Receivables Aging & Collection Composition */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Receivables & Collection Mix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Status breakdown across confirmed AR invoices
            </p>

            {/* Stacked Progress Bar */}
            <div className="mt-5">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600 font-medium">Collection Progress</span>
                <span className="font-mono-num font-semibold text-[#0F2942]">
                  {collectionRate.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-sm overflow-hidden flex">
                <div
                  className="bg-emerald-600 h-full transition-all"
                  style={{ width: `${Math.min(100, collectionRate)}%` }}
                  title={`Collected: ${formatINR(metrics.totalCollectedCash)}`}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-500 font-mono-num">
                <span>Cash Collected: {formatINR(metrics.totalCollectedCash)}</span>
                <span>Outstanding AR: {formatINR(metrics.outstandingReceivables)}</span>
              </div>
            </div>

            {/* Status Breakdown Bars */}
            <div className="mt-6 space-y-3.5">
              {[
                { label: 'Paid', count: paidCount, color: 'bg-emerald-600' },
                { label: 'Partially Paid', count: partialCount, color: 'bg-teal-600' },
                { label: 'Pending', count: pendingCount, color: 'bg-amber-500' },
                { label: 'Overdue', count: overdueCount, color: 'bg-red-600' },
              ].map((item) => {
                const pct = Math.round((item.count / totalConfirmedCount) * 100);
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="font-mono-num text-slate-600">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden">
                      <div className={`h-full ${item.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Draft invoices awaiting confirmation: <strong className="text-[#0F2942] font-mono-num">{metrics.draftInvoicesCount}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="font-semibold text-[#0F2942] hover:text-[#0D9488] whitespace-nowrap"
            >
              Open Reports
            </button>
          </div>
        </div>
      </section>

      {/* Recent Financial Transactions Table */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Recent Financial Transactions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unified general ledger activity across invoices, client receipts, and operating expenses
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="group" aria-label="Filter transactions">
            {(
              [
                { id: 'all', label: 'All Entries' },
                { id: 'inflow', label: 'Revenue & Receipts' },
                { id: 'outflow', label: 'Expenses' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
                  txFilter === tab.id
                    ? 'bg-white text-[#0F2942] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F2942]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Document No.</th>
                <th className="py-2.5 px-4">Transaction Type</th>
                <th className="py-2.5 px-4">Counterparty</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {recentTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-4 font-mono-num text-slate-600 whitespace-nowrap">
                    {formatDateDisplay(tx.date)}
                  </td>
                  <td className="py-2.5 px-4 font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                    {tx.docNumber}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      {tx.direction === 'inflow' ? (
                        <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : tx.direction === 'outflow' ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                      ) : null}
                      {tx.type}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[#0F2942]">{tx.counterparty}</td>
                  <td className="py-2.5 px-4 text-slate-600 max-w-xs truncate">{tx.detail}</td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{tx.statusLabel}</td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono-num font-semibold whitespace-nowrap ${
                      tx.direction === 'inflow'
                        ? 'text-emerald-700'
                        : tx.direction === 'outflow'
                        ? 'text-red-700'
                        : 'text-[#0F2942]'
                    }`}
                  >
                    {tx.direction === 'outflow' ? '-' : ''}
                    {formatINR(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
