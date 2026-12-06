import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  FilePlus2,
  Plus,
  Receipt,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  DepartmentName,
  ExpenseCategory,
  InvoicePaymentMethod,
  InvoiceStatus,
  ReceivableInvoice,
  SupplierPayable,
} from '../types/finance';
import {
  formatDateDisplay,
  formatINR,
  resolveInvoiceStatus,
  SIMULATION_REFERENCE_DATE,
} from '../utils/formatters';
import { StatusText } from './StatusText';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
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

export const ReceivablesPayablesModule: React.FC = () => {
  const {
    state,
    metrics,
    createDraftInvoice,
    confirmInvoice,
    recordInvoicePayment,
    addSupplierPayable,
    recordPayablePayment,
  } = useFinance();

  const [ledgerTab, setLedgerTab] = useState<'ar' | 'ap'>('ar');
  const [arStatusFilter, setArStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Draft invoice generation modal
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [selectedPlacementId, setSelectedPlacementId] = useState('');
  const [draftDate, setDraftDate] = useState(SIMULATION_REFERENCE_DATE);
  const [draftNotes, setDraftNotes] = useState('');

  // AR Payment modal
  const [payingInvoice, setPayingInvoice] = useState<ReceivableInvoice | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [arPayForm, setArPayForm] = useState({
    date: SIMULATION_REFERENCE_DATE,
    amount: 0,
    method: 'NEFT' as InvoicePaymentMethod,
    referenceNumber: '',
    notes: '',
  });
  const [arPayError, setArPayError] = useState<string | null>(null);

  // New AP Payable modal
  const [showApModal, setShowApModal] = useState(false);
  const [apForm, setApForm] = useState({
    vendorName: '',
    vendorInvoiceNo: '',
    category: 'Job Portals' as ExpenseCategory,
    department: 'IT & Tech Recruitment' as DepartmentName,
    invoiceDate: SIMULATION_REFERENCE_DATE,
    dueDate: '2026-12-31',
    amount: 0,
    description: '',
  });
  const [apError, setApError] = useState<string | null>(null);

  // AP Payment modal
  const [payingAp, setPayingAp] = useState<SupplierPayable | null>(null);
  const [apPayForm, setApPayForm] = useState({
    date: SIMULATION_REFERENCE_DATE,
    amount: 0,
    method: 'NEFT' as 'NEFT' | 'RTGS' | 'Corporate Card' | 'Cheque',
    referenceNumber: '',
  });
  const [apPayError, setApPayError] = useState<string | null>(null);

  const clientMap = useMemo(() => new Map(state.clients.map((c) => [c.id, c])), [state.clients]);
  const placementMap = useMemo(
    () => new Map(state.placements.map((p) => [p.id, p])),
    [state.placements]
  );

  const unbilledPlacements = useMemo(() => {
    const invoicedPlacementIds = new Set(state.receivables.map((inv) => inv.placementId));
    return state.placements.filter((p) => !invoicedPlacementIds.has(p.id));
  }, [state.placements, state.receivables]);

  const openReceivables = useMemo(
    () =>
      state.receivables.filter(
        (inv) => inv.status !== 'Draft' && Math.max(0, inv.amount - inv.paidAmount) > 0
      ),
    [state.receivables]
  );

  const filteredReceivables = useMemo(() => {
    if (arStatusFilter === 'All') return state.receivables;
    return state.receivables.filter((inv) => inv.status === arStatusFilter);
  }, [state.receivables, arStatusFilter]);

  const toggleHistoryRow = (invoiceId: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [invoiceId]: !prev[invoiceId] }));
  };

  const openDraftModal = () => {
    setSelectedPlacementId(unbilledPlacements[0]?.id ?? '');
    setDraftDate(SIMULATION_REFERENCE_DATE);
    setDraftNotes('');
    setShowDraftModal(true);
  };

  const handleCreateDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlacementId) return;
    const created = createDraftInvoice(selectedPlacementId, draftDate, draftNotes);
    setShowDraftModal(false);
    if (created) {
      setBannerMessage(
        `Created draft invoice ${created.invoiceNumber} (${formatINR(
          created.amount
        )}). Click "Confirm Invoice" to post it to Accounts Receivable.`
      );
    }
  };

  const handleConfirmInvoice = (inv: ReceivableInvoice) => {
    confirmInvoice(inv.id);
    setBannerMessage(
      `Invoice ${inv.invoiceNumber} confirmed and posted to Accounts Receivable (${formatINR(
        inv.amount
      )}).`
    );
  };

  const openArPaymentModal = (inv: ReceivableInvoice) => {
    const remaining = Math.max(0, inv.amount - inv.paidAmount);
    setPayingInvoice(inv);
    setArPayForm({
      date: SIMULATION_REFERENCE_DATE,
      amount: remaining,
      method: 'NEFT',
      referenceNumber: `UTR-${Math.floor(100000 + Math.random() * 900000)}`,
      notes: '',
    });
    setArPayError(null);
  };

  const handleSelectInvoiceInPaymentModal = (invoiceId: string) => {
    const nextInv = openReceivables.find((inv) => inv.id === invoiceId);
    if (!nextInv) return;
    const remaining = Math.max(0, nextInv.amount - nextInv.paidAmount);
    setPayingInvoice(nextInv);
    setArPayForm((prev) => ({
      ...prev,
      amount: remaining,
      notes: '',
    }));
    setArPayError(null);
  };

  const handleRecordArPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    const remaining = Math.max(0, payingInvoice.amount - payingInvoice.paidAmount);
    const paymentAmount = Number(arPayForm.amount) || 0;
    if (paymentAmount <= 0) {
      setArPayError('Payment amount must be greater than ₹0.');
      return;
    }
    if (paymentAmount > remaining) {
      setArPayError(
        `Payment amount (${formatINR(paymentAmount)}) cannot exceed the outstanding balance of ${formatINR(remaining)}.`
      );
      return;
    }
    if (!arPayForm.date) {
      setArPayError('Payment date is required.');
      return;
    }
    if (!arPayForm.referenceNumber.trim()) {
      setArPayError('Transaction Reference Number is required.');
      return;
    }
    const newPaidTotal = payingInvoice.paidAmount + paymentAmount;
    const nextStatus = resolveInvoiceStatus(
      payingInvoice.status,
      payingInvoice.amount,
      newPaidTotal,
      payingInvoice.dueDate
    );
    recordInvoicePayment(payingInvoice.id, {
      ...arPayForm,
      amount: paymentAmount,
      referenceNumber: arPayForm.referenceNumber.trim(),
      notes: arPayForm.notes.trim(),
    });
    setExpandedHistoryIds((prev) => ({ ...prev, [payingInvoice.id]: true }));
    setPayingInvoice(null);
    setBannerMessage(
      `Receipt recorded: ${formatINR(paymentAmount)} via ${arPayForm.method} (Ref: ${arPayForm.referenceNumber.trim()}) against ${payingInvoice.invoiceNumber}. Status updated to ${nextStatus}.`
    );
  };

  const handleAddSupplierPayable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!apForm.vendorName.trim() || !apForm.vendorInvoiceNo.trim()) {
      setApError('Vendor name and vendor invoice number are required.');
      return;
    }
    if (apForm.amount <= 0) {
      setApError('Invoice amount must be greater than ₹0.');
      return;
    }
    const created = addSupplierPayable(apForm);
    setShowApModal(false);
    setApForm({
      vendorName: '',
      vendorInvoiceNo: '',
      category: 'Job Portals',
      department: 'IT & Tech Recruitment',
      invoiceDate: SIMULATION_REFERENCE_DATE,
      dueDate: '2026-12-31',
      amount: 0,
      description: '',
    });
    setBannerMessage(`Recorded supplier invoice ${created.voucherNumber} for ${created.vendorName}.`);
  };

  const openApPaymentModal = (ap: SupplierPayable) => {
    const remaining = Math.max(0, ap.amount - ap.paidAmount);
    setPayingAp(ap);
    setApPayForm({
      date: SIMULATION_REFERENCE_DATE,
      amount: remaining,
      method: 'NEFT',
      referenceNumber: `ORANE-AP-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setApPayError(null);
  };

  const handleRecordApPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingAp) return;
    const remaining = Math.max(0, payingAp.amount - payingAp.paidAmount);
    if (apPayForm.amount <= 0 || apPayForm.amount > remaining) {
      setApPayError(`Payment amount must be between ₹1 and ${formatINR(remaining)}.`);
      return;
    }
    recordPayablePayment(payingAp.id, apPayForm);
    setPayingAp(null);
    setBannerMessage(
      `Recorded vendor payment of ${formatINR(apPayForm.amount)} for ${payingAp.voucherNumber}.`
    );
  };

  const totalApAmount = state.payables.reduce((s, p) => s + p.amount, 0);
  const totalApPaid = state.payables.reduce((s, p) => s + p.paidAmount, 0);

  return (
    <div className="space-y-6">
      {bannerMessage && (
        <div className="bg-white border border-teal-300 rounded-lg px-4 py-3 flex items-center justify-between gap-4 text-xs text-[#0F2942]">
          <span className="font-medium">{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Confirmed Billed AR</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {formatINR(metrics.totalPlacementRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Collected: {formatINR(metrics.totalCollectedCash)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Outstanding Receivables</p>
          <p className="mt-1.5 text-xl font-bold text-amber-700 font-mono-num">
            {formatINR(metrics.outstandingReceivables)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.overdueInvoicesCount} overdue · {metrics.pendingInvoicesCount} open
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Draft / Unbilled Placements</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {metrics.draftInvoicesCount} Draft · {unbilledPlacements.length} Unbilled
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Draft value: {formatINR(metrics.draftInvoicesAmount)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Outstanding Payables (AP)</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {formatINR(metrics.totalPayablesOutstanding)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Paid: {formatINR(totalApPaid)} of {formatINR(totalApAmount)}
          </p>
        </div>
      </div>

      {/* Main AR / AP Container */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={ledgerTab === 'ar'}
              onClick={() => setLedgerTab('ar')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                ledgerTab === 'ar'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Accounts Receivable ({state.receivables.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ledgerTab === 'ap'}
              onClick={() => setLedgerTab('ap')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                ledgerTab === 'ap'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Accounts Payable ({state.payables.length})
            </button>
          </div>

          {ledgerTab === 'ar' ? (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={arStatusFilter}
                onChange={(e) => setArStatusFilter(e.target.value as 'All' | InvoiceStatus)}
                aria-label="Filter invoices by status"
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
              >
                <option value="All">All Invoice Statuses</option>
                <option value="Draft">Draft (Unconfirmed)</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Pending">Pending</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Overdue">Overdue</option>
                <option value="Paid">Paid</option>
              </select>

              <button
                type="button"
                onClick={() => openReceivables[0] && openArPaymentModal(openReceivables[0])}
                disabled={openReceivables.length === 0}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0D9488] text-white rounded-md hover:bg-[#0F766E] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Receipt
              </button>

              <button
                type="button"
                onClick={openDraftModal}
                disabled={unbilledPlacements.length === 0}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Draft Invoice from Placement
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setApError(null);
                setShowApModal(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Supplier Invoice
            </button>
          )}
        </div>

        {/* AR Table */}
        {ledgerTab === 'ar' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Invoice No.</th>
                  <th className="py-2.5 px-4">Client & Placement</th>
                  <th className="py-2.5 px-4">Invoice / Due Date</th>
                  <th className="py-2.5 px-4 text-right">Invoice Amount</th>
                  <th className="py-2.5 px-4 text-right">Paid Amount</th>
                  <th className="py-2.5 px-4 text-right">Balance Due</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredReceivables.map((inv) => {
                  const client = clientMap.get(inv.clientId);
                  const placement = placementMap.get(inv.placementId);
                  const balanceDue = Math.max(0, inv.amount - inv.paidAmount);
                  const isHistoryOpen = !!expandedHistoryIds[inv.id];

                  return (
                    <React.Fragment key={inv.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-mono-num font-semibold text-[#0F2942] whitespace-nowrap">
                          <div>{inv.invoiceNumber}</div>
                          {inv.payments.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleHistoryRow(inv.id)}
                              className="mt-0.5 text-[11px] font-normal text-[#0D9488] hover:text-[#0F766E] inline-flex items-center gap-0.5"
                            >
                              {inv.payments.length} receipt{inv.payments.length > 1 ? 's' : ''}
                              {isHistoryOpen ? (
                                <ChevronUp className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3 h-3" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0F2942]">
                            {client?.companyName ?? 'Client'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {placement
                              ? `${placement.placementCode} · ${placement.candidateName}`
                              : 'Placement Fee'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-slate-600 whitespace-nowrap">
                          <div>Issued: {formatDateDisplay(inv.invoiceDate)}</div>
                          <div className="text-[11px] text-slate-500">
                            Due: {formatDateDisplay(inv.dueDate)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                          {formatINR(inv.amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                          {formatINR(inv.paidAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2942] whitespace-nowrap">
                          {formatINR(balanceDue)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusText status={inv.status} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {inv.payments.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleHistoryRow(inv.id)}
                                className="px-2 py-1.5 text-[11px] font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50"
                              >
                                {isHistoryOpen ? 'Hide History' : 'History'}
                              </button>
                            )}
                            {inv.status === 'Draft' ? (
                              <button
                                type="button"
                                onClick={() => handleConfirmInvoice(inv)}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Confirm Invoice
                              </button>
                            ) : balanceDue > 0 ? (
                              <button
                                type="button"
                                onClick={() => openArPaymentModal(inv)}
                                className="px-2.5 py-1.5 text-xs font-semibold bg-[#0D9488] text-white rounded-md hover:bg-[#0F766E]"
                              >
                                Record Payment
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Settled</span>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isHistoryOpen && inv.payments.length > 0 && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={8} className="px-6 py-3">
                            <div className="text-[11px] font-semibold text-[#0F2942] mb-2">
                              Payment History for {inv.invoiceNumber} ({inv.payments.length} receipt
                              {inv.payments.length > 1 ? 's' : ''})
                            </div>
                            <table className="w-full text-left border-collapse bg-white border border-slate-200 rounded-md">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                                  <th className="py-1.5 px-3">Payment Date</th>
                                  <th className="py-1.5 px-3">Payment Mode</th>
                                  <th className="py-1.5 px-3">Transaction Reference</th>
                                  <th className="py-1.5 px-3">Notes</th>
                                  <th className="py-1.5 px-3 text-right">Amount Received</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-[11px]">
                                {inv.payments.map((p) => (
                                  <tr key={p.id}>
                                    <td className="py-1.5 px-3 font-mono-num text-slate-700 whitespace-nowrap">
                                      {formatDateDisplay(p.date)}
                                    </td>
                                    <td className="py-1.5 px-3 text-slate-700 whitespace-nowrap">
                                      {p.method}
                                    </td>
                                    <td className="py-1.5 px-3 font-mono-num text-[#0F2942] whitespace-nowrap">
                                      {p.referenceNumber}
                                    </td>
                                    <td className="py-1.5 px-3 text-slate-500">
                                      {p.notes || '—'}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono-num font-semibold text-emerald-700 whitespace-nowrap">
                                      {formatINR(p.amount)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {filteredReceivables.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                      No receivable invoices found for the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* AP Table */}
        {ledgerTab === 'ap' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Voucher & Ref</th>
                  <th className="py-2.5 px-4">Vendor & Category</th>
                  <th className="py-2.5 px-4">Invoice / Due Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Paid</th>
                  <th className="py-2.5 px-4 text-right">Outstanding</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {state.payables.map((ap) => {
                  const balanceDue = Math.max(0, ap.amount - ap.paidAmount);
                  return (
                    <tr key={ap.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono-num whitespace-nowrap">
                        <div className="font-semibold text-[#0F2942]">{ap.voucherNumber}</div>
                        <div className="text-[11px] text-slate-500">{ap.vendorInvoiceNo}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2942]">{ap.vendorName}</div>
                        <div className="text-[11px] text-slate-500">
                          {ap.category} · {ap.department}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-num text-slate-600 whitespace-nowrap">
                        <div>{formatDateDisplay(ap.invoiceDate)}</div>
                        <div className="text-[11px] text-slate-500">
                          Due: {formatDateDisplay(ap.dueDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-medium text-[#0F2942] whitespace-nowrap">
                        {formatINR(ap.amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                        {formatINR(ap.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2942] whitespace-nowrap">
                        {formatINR(balanceDue)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusText status={ap.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {balanceDue > 0 ? (
                          <button
                            type="button"
                            onClick={() => openApPaymentModal(ap)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C]"
                          >
                            Pay Vendor
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Settled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Generate Draft Invoice from Unbilled Placement */}
      {showDraftModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">Generate Draft Client Invoice</h3>
              <button type="button" onClick={() => setShowDraftModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDraft} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Unbilled Placement *</label>
                <select
                  value={selectedPlacementId}
                  onChange={(e) => setSelectedPlacementId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                >
                  {unbilledPlacements.map((p) => {
                    const c = clientMap.get(p.clientId);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.placementCode} — {p.candidateName} ({c?.companyName}) · {formatINR(p.calculatedFee)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Invoice Date *</label>
                <input
                  type="date"
                  required
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Billing Notes</label>
                <input
                  type="text"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="PO reference or billing instruction"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowDraftModal(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-semibold rounded-md hover:bg-[#163A5C]">
                  Create Draft Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Payment / Add Receipt */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                Record Payment / Add Receipt
              </h3>
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordArPayment} className="p-6 space-y-4 text-xs">
              {arPayError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {arPayError}
                </div>
              )}

              {/* 1. Select Invoice */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select Invoice *
                </label>
                <select
                  value={payingInvoice.id}
                  onChange={(e) => handleSelectInvoiceInPaymentModal(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                >
                  {openReceivables.map((inv) => {
                    const clientName = clientMap.get(inv.clientId)?.companyName ?? 'Client';
                    const rem = Math.max(0, inv.amount - inv.paidAmount);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {clientName} (Due: {formatINR(rem)})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* 2. Invoice Amount & Balance Summary */}
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md font-mono-num">
                <div>
                  <span className="block text-[11px] text-slate-500">Invoice Amount</span>
                  <strong className="text-sm text-[#0F2942]">
                    {formatINR(payingInvoice.amount)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Already Paid</span>
                  <strong className="text-sm text-emerald-700">
                    {formatINR(payingInvoice.paidAmount)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Outstanding Balance</span>
                  <strong className="text-sm text-amber-700">
                    {formatINR(Math.max(0, payingInvoice.amount - payingInvoice.paidAmount))}
                  </strong>
                </div>
              </div>

              {/* 3. Payment Amount & 4. Payment Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payment Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={arPayForm.amount || ''}
                    onChange={(e) => {
                      setArPayForm({ ...arPayForm, amount: Number(e.target.value) });
                      if (arPayError) setArPayError(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={arPayForm.date}
                    onChange={(e) => setArPayForm({ ...arPayForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              {/* Live Calculation Preview */}
              {(() => {
                const rem = Math.max(0, payingInvoice.amount - payingInvoice.paidAmount);
                const entered = Number(arPayForm.amount) || 0;
                const afterPaid = payingInvoice.paidAmount + Math.max(0, entered);
                const afterBalance = Math.max(0, payingInvoice.amount - afterPaid);
                const previewStatus =
                  entered > rem
                    ? 'Exceeds Balance'
                    : resolveInvoiceStatus(
                        payingInvoice.status,
                        payingInvoice.amount,
                        afterPaid,
                        payingInvoice.dueDate
                      );

                return (
                  <div className="px-3 py-2 bg-[#F4F7FA] border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num">
                    <span className="text-slate-600">
                      Balance after payment:{' '}
                      <strong className={entered > rem ? 'text-red-700' : 'text-[#0F2942]'}>
                        {entered > rem ? 'Invalid' : formatINR(afterBalance)}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      New status:{' '}
                      <strong className={entered > rem ? 'text-red-700' : 'text-[#0F766E]'}>
                        {previewStatus}
                      </strong>
                    </span>
                  </div>
                );
              })()}

              {/* 5. Payment Mode & 6. Transaction Reference Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payment Mode *
                  </label>
                  <select
                    value={arPayForm.method}
                    onChange={(e) =>
                      setArPayForm({
                        ...arPayForm,
                        method: e.target.value as InvoicePaymentMethod,
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Transaction Reference Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={arPayForm.referenceNumber}
                    onChange={(e) => setArPayForm({ ...arPayForm, referenceNumber: e.target.value })}
                    placeholder="UTR / Reference / Receipt No."
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              {/* 7. Notes (optional) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={arPayForm.notes}
                  onChange={(e) => setArPayForm({ ...arPayForm, notes: e.target.value })}
                  placeholder="Installment details, bank branch, or remittance remarks"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              {/* Prior Payment History inside Modal */}
              {payingInvoice.payments.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <p className="font-semibold text-slate-700 mb-2">
                    Previous Receipts ({payingInvoice.payments.length})
                  </p>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {payingInvoice.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200"
                      >
                        <span className="font-mono-num text-slate-600">
                          {formatDateDisplay(p.date)} · {p.method} · {p.referenceNumber}
                        </span>
                        <span className="font-mono-num font-semibold text-emerald-700">
                          {formatINR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0D9488] text-white font-semibold rounded-md hover:bg-[#0F766E]"
                >
                  Record Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Supplier Invoice (AP) */}
      {showApModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">Record Supplier Invoice (AP)</h3>
              <button type="button" onClick={() => setShowApModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSupplierPayable} className="p-6 space-y-4 text-xs">
              {apError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {apError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Name *</label>
                  <input
                    type="text"
                    required
                    value={apForm.vendorName}
                    onChange={(e) => setApForm({ ...apForm, vendorName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Invoice No. *</label>
                  <input
                    type="text"
                    required
                    value={apForm.vendorInvoiceNo}
                    onChange={(e) => setApForm({ ...apForm, vendorInvoiceNo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={apForm.category}
                    onChange={(e) => setApForm({ ...apForm, category: e.target.value as ExpenseCategory })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={apForm.department}
                    onChange={(e) => setApForm({ ...apForm, department: e.target.value as DepartmentName })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invoice Date</label>
                  <input
                    type="date"
                    required
                    value={apForm.invoiceDate}
                    onChange={(e) => setApForm({ ...apForm, invoiceDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={apForm.dueDate}
                    onChange={(e) => setApForm({ ...apForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={apForm.amount || ''}
                    onChange={(e) => setApForm({ ...apForm, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={apForm.description}
                  onChange={(e) => setApForm({ ...apForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowApModal(false)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-semibold rounded-md hover:bg-[#163A5C]">
                  Post Supplier Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record AP Vendor Payment */}
      {payingAp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                Pay Vendor ({payingAp.voucherNumber})
              </h3>
              <button type="button" onClick={() => setPayingAp(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordApPayment} className="p-6 space-y-4 text-xs">
              {apPayError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {apPayError}
                </div>
              )}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex justify-between font-mono-num">
                <span className="text-slate-600">Payable Balance:</span>
                <strong className="text-[#0F2942]">
                  {formatINR(Math.max(0, payingAp.amount - payingAp.paidAmount))}
                </strong>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    max={Math.max(0, payingAp.amount - payingAp.paidAmount)}
                    required
                    value={apPayForm.amount}
                    onChange={(e) => setApPayForm({ ...apPayForm, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={apPayForm.date}
                    onChange={(e) => setApPayForm({ ...apPayForm, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Method</label>
                  <select
                    value={apPayForm.method}
                    onChange={(e) =>
                      setApPayForm({
                        ...apPayForm,
                        method: e.target.value as 'NEFT' | 'RTGS' | 'Corporate Card' | 'Cheque',
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md"
                  >
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="Corporate Card">Corporate Card</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reference No. *</label>
                  <input
                    type="text"
                    required
                    value={apPayForm.referenceNumber}
                    onChange={(e) => setApPayForm({ ...apPayForm, referenceNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setPayingAp(null)} className="px-4 py-2 border border-slate-300 rounded-md text-slate-600">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0F2942] text-white font-semibold rounded-md hover:bg-[#163A5C]">
                  Confirm Vendor Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
