import React, { useMemo, useState } from 'react';
import { Building2, Calculator, Edit3, FilePlus2, Plus, UserCheck, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Client, DepartmentName, FeeMethod, ModuleId } from '../types/finance';
import {
  calculatePlacementFee,
  formatDateDisplay,
  formatFeeFormula,
  formatINR,
  SIMULATION_REFERENCE_DATE,
} from '../utils/formatters';
import { StatusText } from './StatusText';

interface ClientsPlacementsModuleProps {
  onNavigate: (module: ModuleId) => void;
}

const DEPARTMENTS: DepartmentName[] = [
  'IT & Tech Recruitment',
  'Executive Search',
  'BFSI & Finance Hiring',
  'Operations & Delivery',
  'Corporate Administration',
];

export const ClientsPlacementsModule: React.FC<ClientsPlacementsModuleProps> = ({ onNavigate }) => {
  const { state, addClient, updateClient, addPlacement, createDraftInvoice } = useFinance();

  const [activeTab, setActiveTab] = useState<'placements' | 'clients'>('placements');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Client Modal State
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientForm, setClientForm] = useState({
    companyName: '',
    industry: '',
    contactPerson: '',
    email: '',
    phone: '',
    paymentTermsDays: 30,
    feeMethod: 'percentage' as FeeMethod,
    agreedFeeValue: 8,
    agreementNotes: '',
  });
  const [clientError, setClientError] = useState<string | null>(null);

  // Placement Modal State
  const [showPlacementModal, setShowPlacementModal] = useState(false);
  const [placementForm, setPlacementForm] = useState({
    clientId: state.clients[0]?.id ?? '',
    candidateName: '',
    roleTitle: '',
    department: 'IT & Tech Recruitment' as DepartmentName,
    placementDate: SIMULATION_REFERENCE_DATE,
    annualCtc: 800000,
    feeMethod: (state.clients[0]?.feeMethod ?? 'percentage') as FeeMethod,
    agreedFeeValue: state.clients[0]?.agreedFeeValue ?? 8,
    notes: '',
  });
  const [placementError, setPlacementError] = useState<string | null>(null);

  const clientMap = useMemo(
    () => new Map(state.clients.map((c) => [c.id, c])),
    [state.clients]
  );

  const invoiceByPlacement = useMemo(
    () => new Map(state.receivables.map((inv) => [inv.placementId, inv])),
    [state.receivables]
  );

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.clients;
    return state.clients.filter(
      (c) =>
        c.companyName.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [state.clients, searchQuery]);

  const filteredPlacements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.placements;
    return state.placements.filter((p) => {
      const cName = clientMap.get(p.clientId)?.companyName.toLowerCase() ?? '';
      return (
        p.candidateName.toLowerCase().includes(q) ||
        p.roleTitle.toLowerCase().includes(q) ||
        p.placementCode.toLowerCase().includes(q) ||
        cName.includes(q)
      );
    });
  }, [state.placements, clientMap, searchQuery]);

  const openNewClientModal = () => {
    setEditingClient(null);
    setClientForm({
      companyName: '',
      industry: '',
      contactPerson: '',
      email: '',
      phone: '',
      paymentTermsDays: 30,
      feeMethod: 'percentage',
      agreedFeeValue: 8,
      agreementNotes: '',
    });
    setClientError(null);
    setShowClientModal(true);
  };

  const openEditClientModal = (client: Client) => {
    setEditingClient(client);
    setClientForm({
      companyName: client.companyName,
      industry: client.industry,
      contactPerson: client.contactPerson,
      email: client.email,
      phone: client.phone,
      paymentTermsDays: client.paymentTermsDays,
      feeMethod: client.feeMethod,
      agreedFeeValue: client.agreedFeeValue,
      agreementNotes: client.agreementNotes,
    });
    setClientError(null);
    setShowClientModal(true);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.companyName.trim() || !clientForm.contactPerson.trim()) {
      setClientError('Company name and primary contact person are required.');
      return;
    }
    if (clientForm.agreedFeeValue <= 0) {
      setClientError('Agreed fee rate or fixed amount must be greater than zero.');
      return;
    }
    if (clientForm.feeMethod === 'percentage' && clientForm.agreedFeeValue > 100) {
      setClientError('Percentage fee cannot exceed 100%.');
      return;
    }

    if (editingClient) {
      updateClient(editingClient.id, clientForm);
      setBannerMessage(`Updated client agreement for ${clientForm.companyName}.`);
    } else {
      const created = addClient(clientForm);
      setBannerMessage(`Registered new client ${created.companyName} (${created.code}).`);
    }
    setShowClientModal(false);
  };

  const openNewPlacementModal = () => {
    const defaultClient = state.clients[0];
    setPlacementForm({
      clientId: defaultClient?.id ?? '',
      candidateName: '',
      roleTitle: '',
      department: 'IT & Tech Recruitment',
      placementDate: SIMULATION_REFERENCE_DATE,
      annualCtc: 800000,
      feeMethod: defaultClient?.feeMethod ?? 'percentage',
      agreedFeeValue: defaultClient?.agreedFeeValue ?? 8,
      notes: '',
    });
    setPlacementError(null);
    setShowPlacementModal(true);
  };

  const handleClientSelectionForPlacement = (clientId: string) => {
    const chosen = clientMap.get(clientId);
    setPlacementForm((prev) => ({
      ...prev,
      clientId,
      feeMethod: chosen?.feeMethod ?? prev.feeMethod,
      agreedFeeValue: chosen?.agreedFeeValue ?? prev.agreedFeeValue,
    }));
  };

  const previewCalculatedFee = calculatePlacementFee(
    placementForm.annualCtc,
    placementForm.feeMethod,
    placementForm.agreedFeeValue
  );

  const handleSavePlacement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!placementForm.clientId) {
      setPlacementError('Please select a client.');
      return;
    }
    if (!placementForm.candidateName.trim() || !placementForm.roleTitle.trim()) {
      setPlacementError('Candidate name and role title are required.');
      return;
    }
    if (placementForm.annualCtc <= 0) {
      setPlacementError('Annual CTC must be greater than ₹0.');
      return;
    }
    if (placementForm.agreedFeeValue <= 0) {
      setPlacementError('Agreed fee value must be greater than 0.');
      return;
    }
    if (placementForm.feeMethod === 'percentage' && placementForm.agreedFeeValue > 100) {
      setPlacementError('Percentage fee cannot exceed 100%.');
      return;
    }

    const created = addPlacement(placementForm);
    setShowPlacementModal(false);
    setBannerMessage(
      `Recorded placement ${created.placementCode} for ${created.candidateName}. Calculated fee: ${formatINR(
        created.calculatedFee
      )} (not yet invoiced or collected).`
    );
  };

  const handleGenerateDraftInvoice = (placementId: string) => {
    const draft = createDraftInvoice(placementId, SIMULATION_REFERENCE_DATE);
    if (draft) {
      setBannerMessage(
        `Draft invoice ${draft.invoiceNumber} created for ${formatINR(
          draft.amount
        )}. Confirm it in Accounts Receivable to post to revenue.`
      );
    }
  };

  const totalPipelineFees = state.placements.reduce((sum, p) => sum + p.calculatedFee, 0);
  const unbilledCount = state.placements.filter((p) => !invoiceByPlacement.has(p.id)).length;

  return (
    <div className="space-y-6">
      {/* Contextual Notification Banner */}
      {bannerMessage && (
        <div className="bg-white border border-teal-300 rounded-lg px-4 py-3 flex items-center justify-between gap-4 text-xs text-[#0F2942]">
          <div className="flex items-center gap-3">
            <span className="font-medium">{bannerMessage}</span>
            <button
              type="button"
              onClick={() => onNavigate('receivables-payables')}
              className="font-semibold text-[#0D9488] hover:underline whitespace-nowrap"
            >
              Go to Accounts Receivable
            </button>
          </div>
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Active Client Agreements</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {state.clients.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {state.clients.filter((c) => c.feeMethod === 'percentage').length} % CTC ·{' '}
            {state.clients.filter((c) => c.feeMethod === 'fixed').length} Fixed Fee
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Successful Candidate Placements</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F2942] font-mono-num">
            {state.placements.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total placement fees earned: {formatINR(totalPipelineFees)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Unbilled Placements</p>
          <p className="mt-1.5 text-xl font-bold text-[#0F766E] font-mono-num">
            {unbilledCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Placements awaiting draft invoice generation
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'placements'}
              onClick={() => setActiveTab('placements')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'placements'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Placements ({state.placements.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'clients'}
              onClick={() => setActiveTab('clients')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'clients'
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Client Agreements ({state.clients.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'placements'
                  ? 'Search candidate, role, or client...'
                  : 'Search company, code, or contact...'
              }
              className="w-60 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
            <button
              type="button"
              onClick={openNewClientModal}
              className="px-3.5 py-2 text-xs font-semibold border border-[#0F2942] text-[#0F2942] rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Client
            </button>
            <button
              type="button"
              onClick={openNewPlacementModal}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Placement
            </button>
          </div>
        </div>

        {/* Tab 1: Placements Table */}
        {activeTab === 'placements' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Code & Date</th>
                  <th className="py-2.5 px-4">Candidate & Role</th>
                  <th className="py-2.5 px-4">Client & Dept</th>
                  <th className="py-2.5 px-4 text-right">Annual CTC</th>
                  <th className="py-2.5 px-4">Fee Calculation</th>
                  <th className="py-2.5 px-4 text-right">Placement Fee</th>
                  <th className="py-2.5 px-4">Billing Status</th>
                  <th className="py-2.5 px-4 text-right">Workflow Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPlacements.map((p) => {
                  const client = clientMap.get(p.clientId);
                  const linkedInvoice = invoiceByPlacement.get(p.id);

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono-num font-semibold text-[#0F2942]">
                          {p.placementCode}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {formatDateDisplay(p.placementDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2942]">{p.candidateName}</div>
                        <div className="text-[11px] text-slate-500">{p.roleTitle}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">
                          {client?.companyName ?? 'Unknown Client'}
                        </div>
                        <div className="text-[11px] text-slate-500">{p.department}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-slate-700 whitespace-nowrap">
                        {formatINR(p.annualCtc)}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600">
                        <div className="font-medium text-slate-700">
                          {p.feeMethod === 'fixed' ? 'Fixed Fee Model' : `Percentage (${p.agreedFeeValue}% CTC)`}
                        </div>
                        <div className="font-mono-num text-slate-500">
                          {formatFeeFormula(p.annualCtc, p.feeMethod, p.agreedFeeValue, p.calculatedFee)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-[#0F2942] whitespace-nowrap">
                        {formatINR(p.calculatedFee)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {linkedInvoice ? (
                          <div>
                            <StatusText status={linkedInvoice.status} />
                            <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                              {linkedInvoice.invoiceNumber}
                            </div>
                          </div>
                        ) : (
                          <StatusText status="Unbilled" />
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!linkedInvoice ? (
                          <button
                            type="button"
                            onClick={() => handleGenerateDraftInvoice(p.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold bg-[#0D9488] text-white rounded-md hover:bg-[#0F766E] inline-flex items-center gap-1"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                            Generate Draft Invoice
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('receivables-payables')}
                            className="text-xs font-medium text-[#0F2942] hover:text-[#0D9488] underline underline-offset-2"
                          >
                            View Invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredPlacements.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                      No placements match your search criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Clients Master Table */}
        {activeTab === 'clients' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Client ID</th>
                  <th className="py-2.5 px-4">Company & Industry</th>
                  <th className="py-2.5 px-4">Primary Contact</th>
                  <th className="py-2.5 px-4">Fee Agreement Model</th>
                  <th className="py-2.5 px-4 text-right">Agreed Rate / Fee</th>
                  <th className="py-2.5 px-4 text-right">Payment Terms</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredClients.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[#0F2942] whitespace-nowrap">
                      {client.code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F2942]">{client.companyName}</div>
                      <div className="text-[11px] text-slate-500">{client.industry}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">{client.contactPerson}</div>
                      <div className="text-[11px] text-slate-500">
                        {client.email} · {client.phone}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <div className="font-medium">
                        {client.feeMethod === 'fixed'
                          ? 'Fixed Placement Fee'
                          : 'Percentage of Annual CTC'}
                      </div>
                      <div className="text-[11px] text-slate-500 max-w-xs truncate">
                        {client.agreementNotes || 'Standard corporate agreement'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-[#0F2942] whitespace-nowrap">
                      {client.feeMethod === 'fixed'
                        ? formatINR(client.agreedFeeValue)
                        : `${client.agreedFeeValue}% of CTC`}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-600 whitespace-nowrap">
                      Net {client.paymentTermsDays} days
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditClientModal(client)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#0F2942] border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Client Modal */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                {editingClient ? `Edit Client Agreement (${editingClient.code})` : 'Register Client & Fee Agreement'}
              </h3>
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="p-6 space-y-4 text-xs">
              {clientError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {clientError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={clientForm.companyName}
                    onChange={(e) => setClientForm({ ...clientForm, companyName: e.target.value })}
                    placeholder="e.g., Horizon FinTech Pvt Ltd"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Industry Sector</label>
                  <input
                    type="text"
                    value={clientForm.industry}
                    onChange={(e) => setClientForm({ ...clientForm, industry: e.target.value })}
                    placeholder="e.g., Enterprise Software"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={clientForm.contactPerson}
                    onChange={(e) => setClientForm({ ...clientForm, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={clientForm.email}
                    onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={clientForm.phone}
                    onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <p className="font-semibold text-[#0F2942]">Placement Fee Agreement Terms</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Fee Model</label>
                    <select
                      value={clientForm.feeMethod}
                      onChange={(e) => {
                        const method = e.target.value as FeeMethod;
                        setClientForm({
                          ...clientForm,
                          feeMethod: method,
                          agreedFeeValue: method === 'fixed' ? 100000 : 8,
                        });
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                    >
                      <option value="percentage">Percentage of Annual CTC</option>
                      <option value="fixed">Fixed Placement Fee (₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {clientForm.feeMethod === 'fixed' ? 'Fixed Amount (₹)' : 'Fee Percentage (%)'}
                    </label>
                    <input
                      type="number"
                      step={clientForm.feeMethod === 'fixed' ? '1000' : '0.25'}
                      min="0"
                      required
                      value={clientForm.agreedFeeValue}
                      onChange={(e) =>
                        setClientForm({ ...clientForm, agreedFeeValue: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Payment Terms (Days)</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={clientForm.paymentTermsDays}
                      onChange={(e) =>
                        setClientForm({ ...clientForm, paymentTermsDays: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Agreement Notes</label>
                  <input
                    type="text"
                    value={clientForm.agreementNotes}
                    onChange={(e) => setClientForm({ ...clientForm, agreementNotes: e.target.value })}
                    placeholder="Scope, replacement guarantee, or billing schedule"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-md hover:bg-[#163A5C]"
                >
                  {editingClient ? 'Save Changes' : 'Save Client Agreement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Placement Modal */}
      {showPlacementModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0F2942]">
                Record Successful Candidate Placement
              </h3>
              <button
                type="button"
                onClick={() => setShowPlacementModal(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlacement} className="p-6 space-y-4 text-xs">
              {placementError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-red-700 font-medium">
                  {placementError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client *</label>
                  <select
                    value={placementForm.clientId}
                    onChange={(e) => handleClientSelectionForPlacement(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  >
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName} ({c.feeMethod === 'fixed' ? formatINR(c.agreedFeeValue) : `${c.agreedFeeValue}%`})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Practice Department *</label>
                  <select
                    value={placementForm.department}
                    onChange={(e) =>
                      setPlacementForm({ ...placementForm, department: e.target.value as DepartmentName })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Candidate Name *</label>
                  <input
                    type="text"
                    required
                    value={placementForm.candidateName}
                    onChange={(e) =>
                      setPlacementForm({ ...placementForm, candidateName: e.target.value })
                    }
                    placeholder="e.g., Arjun Mehta"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role / Designation *</label>
                  <input
                    type="text"
                    required
                    value={placementForm.roleTitle}
                    onChange={(e) =>
                      setPlacementForm({ ...placementForm, roleTitle: e.target.value })
                    }
                    placeholder="e.g., Senior Solutions Architect"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Annual CTC (INR) *</label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    required
                    value={placementForm.annualCtc}
                    onChange={(e) =>
                      setPlacementForm({ ...placementForm, annualCtc: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Placement Date *</label>
                  <input
                    type="date"
                    required
                    value={placementForm.placementDate}
                    onChange={(e) =>
                      setPlacementForm({ ...placementForm, placementDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              {/* Live Placement Fee Calculation Card */}
              <div className="p-4 bg-[#F4F7FA] border border-slate-200 rounded-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#0F2942] inline-flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-[#0D9488]" />
                    Placement Fee Calculation Model
                  </span>
                  <span className="text-[11px] text-slate-500">Inherited from client MSA (editable)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Calculation Method</label>
                    <select
                      value={placementForm.feeMethod}
                      onChange={(e) => {
                        const method = e.target.value as FeeMethod;
                        setPlacementForm({
                          ...placementForm,
                          feeMethod: method,
                          agreedFeeValue: method === 'fixed' ? 100000 : 8,
                        });
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                    >
                      <option value="percentage">Percentage of Annual CTC (%)</option>
                      <option value="fixed">Fixed Placement Fee (₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      {placementForm.feeMethod === 'fixed' ? 'Fixed Fee Amount (₹)' : 'Agreed Percentage (%)'}
                    </label>
                    <input
                      type="number"
                      step={placementForm.feeMethod === 'fixed' ? '1000' : '0.25'}
                      min="0"
                      required
                      value={placementForm.agreedFeeValue}
                      onChange={(e) =>
                        setPlacementForm({
                          ...placementForm,
                          agreedFeeValue: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md font-mono-num focus:outline-none focus:border-[#0D9488]"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-slate-600 font-mono-num">
                    {placementForm.feeMethod === 'percentage' ? (
                      <>
                        Annual CTC {formatINR(placementForm.annualCtc)} × {placementForm.agreedFeeValue}%
                      </>
                    ) : (
                      <>Fixed Agreement Fee = {formatINR(placementForm.agreedFeeValue)}</>
                    )}
                  </div>
                  <div className="text-sm font-bold text-[#0F2942] font-mono-num">
                    Placement Fee: <span className="text-[#0D9488]">{formatINR(previewCalculatedFee)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPlacementModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-md hover:bg-[#163A5C]"
                >
                  Save Placement Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
