import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PieChart,
  Receipt,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { DashboardModule } from './components/DashboardModule';
import { ClientsPlacementsModule } from './components/ClientsPlacementsModule';
import { ReceivablesPayablesModule } from './components/ReceivablesPayablesModule';
import { ExpensesModule } from './components/ExpensesModule';
import { BudgetsProfitabilityModule } from './components/BudgetsProfitabilityModule';
import { ReportsModule } from './components/ReportsModule';
import { ModuleId } from './types/finance';

interface NavItem {
  id: ModuleId;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Finance Dashboard',
    subtitle: 'Executive KPIs & Ledger Overview',
    icon: LayoutDashboard,
  },
  {
    id: 'clients-placements',
    label: 'Clients & Placements',
    subtitle: 'Agreements, CTC & Fee Calculation',
    icon: Briefcase,
  },
  {
    id: 'receivables-payables',
    label: 'Receivables & Payables',
    subtitle: 'AR Invoicing, Receipts & AP',
    icon: Receipt,
  },
  {
    id: 'expenses',
    label: 'Expenses & Costing',
    subtitle: 'Operating Costs & Allocations',
    icon: Wallet,
  },
  {
    id: 'budgets-profitability',
    label: 'Budgets & Profitability',
    subtitle: 'Cost Centers & Client Margins',
    icon: PieChart,
  },
  {
    id: 'reports',
    label: 'Financial Reports',
    subtitle: 'Dynamic Statements & CSV Export',
    icon: FileSpreadsheet,
  },
];

const FinoraShell: React.FC = () => {
  const {
    user,
    authReady,
    dataReady,
    authError,
    signInWithGoogle,
    signOutUser,
    resetSyntheticData,
  } = useFinance();
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  if (!authReady || (user && !dataReady)) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6 text-[#0F2942]">
        <div className="bg-white border border-slate-200 rounded-lg px-8 py-7 max-w-md w-full text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-md bg-[#0D9488] flex items-center justify-center mx-auto">
            <BarChart3 className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <h1 className="text-base font-bold text-[#0F2942]">FINORA – Finance Management System</h1>
          <p className="text-xs text-slate-500">
            {!authReady
              ? 'Verifying session...'
              : 'Synchronizing persistent ORANE financial ledger...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6 text-[#0F2942]">
        <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-7 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-[#0D9488] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0F2942] leading-tight">
                FINORA – Finance Management System
              </h1>
              <p className="text-xs text-slate-500">Entity: ORANE Recruitment · Academic Simulation</p>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Sign in with your Google account to load and persist your client agreements, placements,
            invoices, payment receipts, expenses, and budgets across browser refreshes and published
            URLs.
          </p>

          {authError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full px-4 py-2.5 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] transition-colors"
          >
            Sign in with Google
          </button>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Inspired by enterprise S/4HANA Finance accounting principles. Not an official SAP
            product. All records are synthetic.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FA] text-[#0F2942]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation (SAP Fiori Navy Shell) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0F2942] text-white flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Brand Area */}
          <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-[#0D9488] flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <div className="text-base font-bold tracking-tight text-white leading-tight">
                  FINORA
                </div>
                <div className="text-[11px] text-slate-300 leading-tight">
                  Finance Management System
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-slate-300 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Entity Context */}
          <div className="px-5 py-3 border-b border-white/10 text-[11px] text-slate-300">
            <div className="font-semibold text-white">Entity: ORANE Recruitment</div>
            <div className="text-slate-400 mt-0.5">Academic Simulation · Synthetic Data</div>
          </div>

          {/* Primary Navigation */}
          <nav className="p-3 space-y-1" aria-label="Primary Finance Modules">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeModule;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectModule(item.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-md transition-colors flex items-center gap-3 ${
                    isActive
                      ? 'bg-[#0D9488] text-white font-semibold'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Academic Disclosure, Account & Reset Data */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-[11px] leading-relaxed text-slate-300">
            Inspired by enterprise S/4HANA Finance accounting principles. Not an official SAP product. All records are synthetic.
          </div>

          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-white/5 border border-white/10 text-[11px]">
            <span className="text-slate-200 truncate" title={user.email ?? undefined}>
              {user.email ?? 'Signed in'}
            </span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="text-slate-300 hover:text-white inline-flex items-center gap-1 shrink-0"
              title="Sign out"
            >
              <LogOut className="w-3 h-3" />
              <span>Sign out</span>
            </button>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full px-3 py-2 text-xs font-medium text-slate-200 border border-white/20 rounded-md hover:bg-white/10 inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Synthetic Data
            </button>
          ) : (
            <div className="p-2.5 bg-white/10 rounded-md space-y-2">
              <p className="text-[11px] text-white font-medium">
                Restore default ORANE dataset?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetSyntheticData();
                    setConfirmReset(false);
                  }}
                  className="flex-1 px-2 py-1 text-[11px] font-semibold bg-[#0D9488] text-white rounded"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 px-2 py-1 text-[11px] text-slate-200 border border-white/20 rounded"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, concise single-line context/action on right */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-[#0F2942] border border-slate-200 rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>FINORA</span>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-[#0F2942] truncate">{currentNav.label}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-[#0F2942] truncate">
                {activeModule === 'dashboard'
                  ? 'FINORA – Finance Management System'
                  : currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline-block text-xs text-slate-500 whitespace-nowrap">
              Simulated Date: <strong className="font-mono-num text-[#0F2942]">02 Dec 2026</strong> · Currency: <strong className="text-[#0F2942]">INR (₹)</strong>
            </span>
            {activeModule !== 'reports' ? (
              <button
                type="button"
                onClick={() => setActiveModule('reports')}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C] whitespace-nowrap shrink-0"
              >
                View Reports
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveModule('dashboard')}
                className="px-3.5 py-2 text-xs font-semibold border border-[#0F2942] text-[#0F2942] rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Back to Dashboard
              </button>
            )}
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{currentNav.subtitle}</span>
            <span>Simulated Business: ORANE Recruitment Agency · Synthetic Academic Dataset</span>
          </div>

          {activeModule === 'dashboard' && <DashboardModule onNavigate={handleSelectModule} />}
          {activeModule === 'clients-placements' && (
            <ClientsPlacementsModule onNavigate={handleSelectModule} />
          )}
          {activeModule === 'receivables-payables' && <ReceivablesPayablesModule />}
          {activeModule === 'expenses' && <ExpensesModule />}
          {activeModule === 'budgets-profitability' && <BudgetsProfitabilityModule />}
          {activeModule === 'reports' && <ReportsModule />}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <FinanceProvider>
        <FinoraShell />
      </FinanceProvider>
    </ErrorBoundary>
  );
}
