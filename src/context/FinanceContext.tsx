import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { SYNTHETIC_FINANCE_DATA } from '../data/syntheticData';
import { auth, googleProvider } from '../lib/firebase';
import {
  loadAndSyncWorkspaceData,
  persistBudgetUpdate,
  persistClientCreate,
  persistClientUpdate,
  persistExpenseCreate,
  persistExpenseDelete,
  persistExpenseUpdate,
  persistPayableCreate,
  persistPayablePayment,
  persistPlacementCreate,
  persistReceivableConfirm,
  persistReceivableCreate,
  persistReceivablePayment,
  resetWorkspaceToSynthetic,
  subscribeToWorkspaceCollections,
} from '../lib/financeFirestore';
import {
  Client,
  DepartmentBudget,
  DepartmentName,
  ExpenseRecord,
  FinanceState,
  InvoicePayment,
  PayablePayment,
  Placement,
  ReceivableInvoice,
  SupplierPayable,
} from '../types/finance';
import {
  addDaysISO,
  calculatePlacementFee,
  getMonthKey,
  resolveInvoiceStatus,
  resolvePayableStatus,
  SIMULATION_REFERENCE_DATE,
} from '../utils/formatters';

const STORAGE_KEY = 'finedge_orane_finance_state_v1';

export interface DashboardMetrics {
  totalPlacementRevenue: number;
  totalCollectedCash: number;
  totalOperatingExpenses: number;
  operatingProfit: number;
  profitMarginPct: number;
  outstandingReceivables: number;
  paidInvoicesCount: number;
  paidInvoicesAmount: number;
  pendingInvoicesCount: number;
  pendingInvoicesRemaining: number;
  overdueInvoicesCount: number;
  overdueInvoicesRemaining: number;
  draftInvoicesCount: number;
  draftInvoicesAmount: number;
  totalPayablesOutstanding: number;
}

export interface MonthlySummary {
  monthKey: string;
  billedRevenue: number;
  collectedCash: number;
  operatingExpenses: number;
  netProfit: number;
  profitMarginPct: number;
  invoiceCount: number;
  expenseCount: number;
}

export interface ClientProfitabilityRow {
  client: Client;
  placementsCount: number;
  totalCalculatedFees: number;
  invoicedRevenue: number;
  collectedAmount: number;
  outstandingBalance: number;
  allocatedCosts: number;
  grossProfit: number;
  profitMarginPct: number;
}

export interface DepartmentBudgetComparison {
  budget: DepartmentBudget;
  actualExpense: number;
  variance: number; // positive = under budget, negative = over budget
  utilizationPct: number;
}

interface FinanceContextValue {
  state: FinanceState;
  metrics: DashboardMetrics;
  monthlySummaries: MonthlySummary[];
  clientProfitability: ClientProfitabilityRow[];
  budgetComparisons: DepartmentBudgetComparison[];
  // Auth & Cloud Sync state
  user: User | null;
  authReady: boolean;
  dataReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  // Client actions
  addClient: (client: Omit<Client, 'id' | 'code' | 'createdAt'>) => Client;
  updateClient: (id: string, updates: Partial<Omit<Client, 'id' | 'code'>>) => void;
  // Placement actions
  addPlacement: (placement: Omit<Placement, 'id' | 'placementCode' | 'calculatedFee'>) => Placement;
  // Receivable actions
  createDraftInvoice: (placementId: string, invoiceDate?: string, notes?: string) => ReceivableInvoice | null;
  confirmInvoice: (invoiceId: string) => void;
  recordInvoicePayment: (
    invoiceId: string,
    payment: Omit<InvoicePayment, 'id'>
  ) => void;
  // Payable actions
  addSupplierPayable: (
    payable: Omit<SupplierPayable, 'id' | 'voucherNumber' | 'paidAmount' | 'status' | 'payments'>
  ) => SupplierPayable;
  recordPayablePayment: (
    payableId: string,
    payment: Omit<PayablePayment, 'id'>
  ) => void;
  // Expense actions
  addExpense: (expense: Omit<ExpenseRecord, 'id' | 'expenseCode'>) => ExpenseRecord;
  updateExpense: (id: string, updates: Partial<Omit<ExpenseRecord, 'id' | 'expenseCode'>>) => void;
  deleteExpense: (id: string) => void;
  // Budget actions
  updateBudget: (id: string, updates: Partial<Pick<DepartmentBudget, 'allocatedBudget' | 'owner' | 'notes'>>) => void;
  // System actions
  resetSyntheticData: () => void;
}

const FinanceContext = createContext<FinanceContextValue | undefined>(undefined);

function loadLocalFallbackState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FinanceState;
      if (
        parsed &&
        Array.isArray(parsed.clients) &&
        Array.isArray(parsed.placements) &&
        Array.isArray(parsed.receivables) &&
        Array.isArray(parsed.expenses) &&
        Array.isArray(parsed.budgets)
      ) {
        return {
          ...parsed,
          payables: Array.isArray(parsed.payables) ? parsed.payables : SYNTHETIC_FINANCE_DATA.payables,
        };
      }
    }
  } catch {
    // Fallback to synthetic seed if localStorage is unavailable or malformed
  }
  return SYNTHETIC_FINANCE_DATA;
}

function nextSequenceNumber(values: string[], pattern: RegExp, minBase: number): number {
  let maxVal = minBase;
  for (const val of values) {
    const match = val.match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxVal) {
        maxVal = n;
      }
    }
  }
  return maxVal + 1;
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<FinanceState>(loadLocalFallbackState);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [persistenceError, setPersistenceError] = useState<Error | null>(null);

  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueWrite = (task: () => Promise<void>) => {
    writeQueueRef.current = writeQueueRef.current
      .then(task)
      .catch((err) => {
        const errorObj = err instanceof Error ? err : new Error(String(err));
        setPersistenceError(errorObj);
      });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setDataReady(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    let unsubSnapshot: (() => void) | null = null;

    setDataReady(false);

    (async () => {
      try {
        const syncedState = await loadAndSyncWorkspaceData(user.uid, STORAGE_KEY);
        if (cancelled) return;
        setState(syncedState);
        setDataReady(true);

        unsubSnapshot = subscribeToWorkspaceCollections(user.uid, (key, items) => {
          if (cancelled) return;
          setState((prev) => ({
            ...prev,
            [key]: items,
          }));
        });
      } catch (err) {
        if (cancelled) return;
        const errorObj = err instanceof Error ? err : new Error(String(err));
        setPersistenceError(errorObj);
      }
    })();

    return () => {
      cancelled = true;
      if (unsubSnapshot) {
        unsubSnapshot();
      }
    };
  }, [authReady, user]);

  useEffect(() => {
    if (!dataReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }, [state, dataReady]);

  if (persistenceError) {
    throw persistenceError;
  }

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const addClient = (input: Omit<Client, 'id' | 'code' | 'createdAt'>): Client => {
    const nextNum = Math.max(
      1001 + state.clients.length,
      nextSequenceNumber(
        state.clients.map((c) => c.code),
        /^CL-(\d+)$/,
        1000
      )
    );
    const newClient: Client = {
      ...input,
      id: `cli-${Date.now()}`,
      code: `CL-${nextNum}`,
      createdAt: SIMULATION_REFERENCE_DATE,
    };
    setState((prev) => ({ ...prev, clients: [newClient, ...prev.clients] }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistClientCreate(uid, newClient));
    }
    return newClient;
  };

  const updateClient = (id: string, updates: Partial<Omit<Client, 'id' | 'code'>>) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistClientUpdate(uid, id, updates));
    }
  };

  const addPlacement = (
    input: Omit<Placement, 'id' | 'placementCode' | 'calculatedFee'>
  ): Placement => {
    const nextNum = Math.max(
      state.placements.length + 1,
      nextSequenceNumber(
        state.placements.map((p) => p.placementCode),
        /^PL-2026-(\d+)$/,
        0
      )
    );
    const nextSeq = String(nextNum).padStart(3, '0');
    const calculatedFee = calculatePlacementFee(
      input.annualCtc,
      input.feeMethod,
      input.agreedFeeValue
    );
    const newPlacement: Placement = {
      ...input,
      id: `plc-${Date.now()}`,
      placementCode: `PL-2026-${nextSeq}`,
      calculatedFee,
    };
    setState((prev) => ({
      ...prev,
      placements: [newPlacement, ...prev.placements],
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistPlacementCreate(uid, newPlacement));
    }
    return newPlacement;
  };

  const createDraftInvoice = (
    placementId: string,
    invoiceDate: string = SIMULATION_REFERENCE_DATE,
    notes?: string
  ): ReceivableInvoice | null => {
    const existing = state.receivables.find((inv) => inv.placementId === placementId);
    if (existing) return existing;

    const placement = state.placements.find((p) => p.id === placementId);
    if (!placement) return null;

    const client = state.clients.find((c) => c.id === placement.clientId);
    const terms = client?.paymentTermsDays ?? 30;
    const dueDate = addDaysISO(invoiceDate, terms);
    const nextNum = Math.max(
      state.receivables.length + 1,
      nextSequenceNumber(
        state.receivables.map((r) => r.invoiceNumber),
        /^INV-OR-2026-(\d+)$/,
        0
      )
    );
    const nextSeq = String(nextNum).padStart(3, '0');

    const draft: ReceivableInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: `INV-OR-2026-${nextSeq}`,
      clientId: placement.clientId,
      placementId: placement.id,
      invoiceDate,
      dueDate,
      amount: placement.calculatedFee,
      paidAmount: 0,
      status: 'Draft',
      payments: [],
      notes: notes || `Draft invoice generated from ${placement.placementCode} (${placement.candidateName}).`,
    };

    setState((prev) => ({
      ...prev,
      receivables: [draft, ...prev.receivables],
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistReceivableCreate(uid, draft));
    }
    return draft;
  };

  const confirmInvoice = (invoiceId: string) => {
    let updatedInvoice: ReceivableInvoice | null = null;
    setState((prev) => ({
      ...prev,
      receivables: prev.receivables.map((inv) => {
        if (inv.id !== invoiceId || inv.status !== 'Draft') return inv;
        const confirmedStatus = resolveInvoiceStatus('Unpaid', inv.amount, inv.paidAmount, inv.dueDate);
        updatedInvoice = {
          ...inv,
          status: confirmedStatus,
          confirmedAt: SIMULATION_REFERENCE_DATE,
        };
        return updatedInvoice;
      }),
    }));
    if (user && updatedInvoice) {
      const uid = user.uid;
      const target = updatedInvoice;
      enqueueWrite(() => persistReceivableConfirm(uid, target));
    }
  };

  const recordInvoicePayment = (
    invoiceId: string,
    paymentInput: Omit<InvoicePayment, 'id'>
  ) => {
    let updatedInvoice: ReceivableInvoice | null = null;
    setState((prev) => ({
      ...prev,
      receivables: prev.receivables.map((inv) => {
        if (inv.id !== invoiceId || inv.status === 'Draft') return inv;
        const remaining = Math.max(0, inv.amount - inv.paidAmount);
        const requested = Number(paymentInput.amount) || 0;
        if (requested <= 0 || requested > remaining) return inv;

        const newPayment: InvoicePayment = {
          ...paymentInput,
          amount: requested,
          notes: paymentInput.notes?.trim() || undefined,
          id: `pay-r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        };
        const updatedPaid = inv.paidAmount + requested;
        const updatedStatus = resolveInvoiceStatus(
          inv.status,
          inv.amount,
          updatedPaid,
          inv.dueDate
        );

        updatedInvoice = {
          ...inv,
          paidAmount: updatedPaid,
          status: updatedStatus,
          payments: [...inv.payments, newPayment],
        };
        return updatedInvoice;
      }),
    }));
    if (user && updatedInvoice) {
      const uid = user.uid;
      const target = updatedInvoice;
      enqueueWrite(() => persistReceivablePayment(uid, target));
    }
  };

  const addSupplierPayable = (
    input: Omit<SupplierPayable, 'id' | 'voucherNumber' | 'paidAmount' | 'status' | 'payments'>
  ): SupplierPayable => {
    const nextNum = Math.max(
      state.payables.length + 1,
      nextSequenceNumber(
        state.payables.map((ap) => ap.voucherNumber),
        /^VCH-AP-2026-(\d+)$/,
        0
      )
    );
    const nextSeq = String(nextNum).padStart(3, '0');
    const status = resolvePayableStatus(input.amount, 0, input.dueDate);
    const newPayable: SupplierPayable = {
      ...input,
      id: `ap-${Date.now()}`,
      voucherNumber: `VCH-AP-2026-${nextSeq}`,
      paidAmount: 0,
      status,
      payments: [],
    };
    setState((prev) => ({
      ...prev,
      payables: [newPayable, ...prev.payables],
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistPayableCreate(uid, newPayable));
    }
    return newPayable;
  };

  const recordPayablePayment = (
    payableId: string,
    paymentInput: Omit<PayablePayment, 'id'>
  ) => {
    let updatedPayable: SupplierPayable | null = null;
    setState((prev) => ({
      ...prev,
      payables: prev.payables.map((ap) => {
        if (ap.id !== payableId) return ap;
        const remaining = Math.max(0, ap.amount - ap.paidAmount);
        const appliedAmount = Math.min(remaining, Math.max(0, paymentInput.amount));
        if (appliedAmount <= 0) return ap;

        const newPayment: PayablePayment = {
          ...paymentInput,
          amount: appliedAmount,
          id: `pay-p-${Date.now()}`,
        };
        const updatedPaid = ap.paidAmount + appliedAmount;
        const updatedStatus = resolvePayableStatus(ap.amount, updatedPaid, ap.dueDate);

        updatedPayable = {
          ...ap,
          paidAmount: updatedPaid,
          status: updatedStatus,
          payments: [...ap.payments, newPayment],
        };
        return updatedPayable;
      }),
    }));
    if (user && updatedPayable) {
      const uid = user.uid;
      const target = updatedPayable;
      enqueueWrite(() => persistPayablePayment(uid, target));
    }
  };

  const addExpense = (input: Omit<ExpenseRecord, 'id' | 'expenseCode'>): ExpenseRecord => {
    const yymm = input.date.slice(2, 4) + input.date.slice(5, 7);
    const nextSeqNum = Math.max(
      state.expenses.length + 1,
      nextSequenceNumber(
        state.expenses.map((e) => e.expenseCode),
        new RegExp(`^EXP-${yymm}-(\\d+)$`),
        0
      )
    );
    const nextSeq = String(nextSeqNum).padStart(2, '0');
    const newExpense: ExpenseRecord = {
      ...input,
      id: `exp-${Date.now()}`,
      expenseCode: `EXP-${yymm}-${nextSeq}`,
    };
    setState((prev) => ({
      ...prev,
      expenses: [newExpense, ...prev.expenses],
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistExpenseCreate(uid, newExpense));
    }
    return newExpense;
  };

  const updateExpense = (
    id: string,
    updates: Partial<Omit<ExpenseRecord, 'id' | 'expenseCode'>>
  ) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) => (exp.id === id ? { ...exp, ...updates } : exp)),
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistExpenseUpdate(uid, id, updates));
    }
  };

  const deleteExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((exp) => exp.id !== id),
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistExpenseDelete(uid, id));
    }
  };

  const updateBudget = (
    id: string,
    updates: Partial<Pick<DepartmentBudget, 'allocatedBudget' | 'owner' | 'notes'>>
  ) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    }));
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => persistBudgetUpdate(uid, id, updates));
    }
  };

  const resetSyntheticData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(SYNTHETIC_FINANCE_DATA);
    if (user) {
      const uid = user.uid;
      enqueueWrite(() => resetWorkspaceToSynthetic(uid, SYNTHETIC_FINANCE_DATA));
    }
  };

  const metrics = useMemo<DashboardMetrics>(() => {
    const confirmedInvoices = state.receivables.filter((inv) => inv.status !== 'Draft');
    const draftInvoices = state.receivables.filter((inv) => inv.status === 'Draft');

    const totalPlacementRevenue = confirmedInvoices.reduce((sum, inv) => sum + inv.amount, 0);
    const totalCollectedCash = confirmedInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
    const totalOperatingExpenses = state.expenses.reduce((sum, exp) => sum + exp.amount, 0);
    const operatingProfit = totalPlacementRevenue - totalOperatingExpenses;
    const profitMarginPct =
      totalPlacementRevenue > 0 ? (operatingProfit / totalPlacementRevenue) * 100 : 0;

    const outstandingReceivables = confirmedInvoices.reduce(
      (sum, inv) => sum + Math.max(0, inv.amount - inv.paidAmount),
      0
    );

    const paidInvoices = confirmedInvoices.filter((inv) => inv.status === 'Paid');
    const pendingGroup = confirmedInvoices.filter((inv) => inv.status !== 'Paid');
    const overdueGroup = confirmedInvoices.filter((inv) => inv.status === 'Overdue');

    const totalPayablesOutstanding = state.payables.reduce(
      (sum, ap) => sum + Math.max(0, ap.amount - ap.paidAmount),
      0
    );

    return {
      totalPlacementRevenue,
      totalCollectedCash,
      totalOperatingExpenses,
      operatingProfit,
      profitMarginPct,
      outstandingReceivables,
      paidInvoicesCount: paidInvoices.length,
      paidInvoicesAmount: paidInvoices.reduce((sum, inv) => sum + inv.amount, 0),
      pendingInvoicesCount: pendingGroup.length,
      pendingInvoicesRemaining: pendingGroup.reduce(
        (sum, inv) => sum + Math.max(0, inv.amount - inv.paidAmount),
        0
      ),
      overdueInvoicesCount: overdueGroup.length,
      overdueInvoicesRemaining: overdueGroup.reduce(
        (sum, inv) => sum + Math.max(0, inv.amount - inv.paidAmount),
        0
      ),
      draftInvoicesCount: draftInvoices.length,
      draftInvoicesAmount: draftInvoices.reduce((sum, inv) => sum + inv.amount, 0),
      totalPayablesOutstanding,
    };
  }, [state.receivables, state.expenses, state.payables]);

  const monthlySummaries = useMemo<MonthlySummary[]>(() => {
    const monthSet = new Set<string>(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);

    state.receivables
      .filter((inv) => inv.status !== 'Draft')
      .forEach((inv) => {
        monthSet.add(getMonthKey(inv.invoiceDate));
        inv.payments.forEach((p) => monthSet.add(getMonthKey(p.date)));
      });
    state.expenses.forEach((exp) => monthSet.add(getMonthKey(exp.date)));

    const sortedMonths = Array.from(monthSet).sort();

    return sortedMonths.map((monthKey) => {
      const monthInvoices = state.receivables.filter(
        (inv) => inv.status !== 'Draft' && getMonthKey(inv.invoiceDate) === monthKey
      );
      const billedRevenue = monthInvoices.reduce((sum, inv) => sum + inv.amount, 0);

      let collectedCash = 0;
      state.receivables.forEach((inv) => {
        inv.payments.forEach((p) => {
          if (getMonthKey(p.date) === monthKey) {
            collectedCash += p.amount;
          }
        });
      });

      const monthExpenses = state.expenses.filter((exp) => getMonthKey(exp.date) === monthKey);
      const operatingExpenses = monthExpenses.reduce((sum, exp) => sum + exp.amount, 0);

      const netProfit = billedRevenue - operatingExpenses;
      const profitMarginPct = billedRevenue > 0 ? (netProfit / billedRevenue) * 100 : 0;

      return {
        monthKey,
        billedRevenue,
        collectedCash,
        operatingExpenses,
        netProfit,
        profitMarginPct,
        invoiceCount: monthInvoices.length,
        expenseCount: monthExpenses.length,
      };
    });
  }, [state.receivables, state.expenses]);

  const clientProfitability = useMemo<ClientProfitabilityRow[]>(() => {
    return state.clients.map((client) => {
      const clientPlacements = state.placements.filter((p) => p.clientId === client.id);
      const totalCalculatedFees = clientPlacements.reduce((sum, p) => sum + p.calculatedFee, 0);

      const confirmedInvoices = state.receivables.filter(
        (inv) => inv.clientId === client.id && inv.status !== 'Draft'
      );
      const invoicedRevenue = confirmedInvoices.reduce((sum, inv) => sum + inv.amount, 0);
      const collectedAmount = confirmedInvoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
      const outstandingBalance = confirmedInvoices.reduce(
        (sum, inv) => sum + Math.max(0, inv.amount - inv.paidAmount),
        0
      );

      const placementIds = new Set(clientPlacements.map((p) => p.id));
      const allocatedCosts = state.expenses
        .filter(
          (exp) =>
            exp.allocatedClientId === client.id ||
            (exp.allocatedPlacementId && placementIds.has(exp.allocatedPlacementId))
        )
        .reduce((sum, exp) => sum + exp.amount, 0);

      const grossProfit = invoicedRevenue - allocatedCosts;
      const profitMarginPct = invoicedRevenue > 0 ? (grossProfit / invoicedRevenue) * 100 : 0;

      return {
        client,
        placementsCount: clientPlacements.length,
        totalCalculatedFees,
        invoicedRevenue,
        collectedAmount,
        outstandingBalance,
        allocatedCosts,
        grossProfit,
        profitMarginPct,
      };
    });
  }, [state.clients, state.placements, state.receivables, state.expenses]);

  const budgetComparisons = useMemo<DepartmentBudgetComparison[]>(() => {
    const deptExpensesMap: Record<DepartmentName, number> = {
      'Executive Search': 0,
      'IT & Tech Recruitment': 0,
      'BFSI & Finance Hiring': 0,
      'Operations & Delivery': 0,
      'Corporate Administration': 0,
    };

    state.expenses.forEach((exp) => {
      deptExpensesMap[exp.department] = (deptExpensesMap[exp.department] || 0) + exp.amount;
    });

    return state.budgets.map((budget) => {
      const actualExpense = deptExpensesMap[budget.department] || 0;
      const variance = budget.allocatedBudget - actualExpense;
      const utilizationPct =
        budget.allocatedBudget > 0 ? (actualExpense / budget.allocatedBudget) * 100 : 0;
      return {
        budget,
        actualExpense,
        variance,
        utilizationPct,
      };
    });
  }, [state.budgets, state.expenses]);

  return (
    <FinanceContext.Provider
      value={{
        state,
        metrics,
        monthlySummaries,
        clientProfitability,
        budgetComparisons,
        user,
        authReady,
        dataReady,
        authError,
        signInWithGoogle,
        signOutUser,
        addClient,
        updateClient,
        addPlacement,
        createDraftInvoice,
        confirmInvoice,
        recordInvoicePayment,
        addSupplierPayable,
        recordPayablePayment,
        addExpense,
        updateExpense,
        deleteExpense,
        updateBudget,
        resetSyntheticData,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) {
    throw new Error('useFinance must be used within FinanceProvider');
  }
  return ctx;
}
