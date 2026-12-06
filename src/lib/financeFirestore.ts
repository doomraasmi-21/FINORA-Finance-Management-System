import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { SYNTHETIC_FINANCE_DATA } from '../data/syntheticData';
import {
  Client,
  DepartmentBudget,
  ExpenseRecord,
  FinanceState,
  InvoicePayment,
  PayablePayment,
  Placement,
  ReceivableInvoice,
  SupplierPayable,
} from '../types/finance';
import { SIMULATION_REFERENCE_DATE } from '../utils/formatters';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_DOCS_PER_COLLECTION = 500;
// Keep batch chunks <= 5 so relational exists()/get() rule checks never exceed Firestore's 20-lookup per-batch cap.
const BATCH_CHUNK_SIZE = 5;

const ALLOWED_INVOICE_STATUSES = new Set([
  'Draft',
  'Unpaid',
  'Pending',
  'Partially Paid',
  'Paid',
  'Overdue',
]);

const ALLOWED_INVOICE_METHODS = new Set([
  'NEFT',
  'RTGS',
  'UPI',
  'Bank Transfer',
  'Cash',
  'IMPS',
  'Cheque',
  'UPI Corporate',
]);

const ALLOWED_PAYABLE_STATUSES = new Set(['Pending', 'Partially Paid', 'Paid', 'Overdue']);
const ALLOWED_PAYABLE_METHODS = new Set(['NEFT', 'RTGS', 'Corporate Card', 'Cheque']);

function trimMax(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value : fallback;
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function safeDocId(value: string, fallbackPrefix: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function safeCodeStr(value: string, fallback: string, maxLen: number): string {
  const upper = value.toUpperCase().replace(/[^A-Z0-9-]/g, '-').slice(0, maxLen);
  return upper.length >= 2 ? upper : fallback;
}

function safeDateStr(value: unknown, fallback = SIMULATION_REFERENCE_DATE): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  return fallback;
}

function safeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function serializeClient(uid: string, c: Client, isCreate: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: safeDocId(c.id, 'cli'),
    ownerId: uid,
    code: safeCodeStr(c.code, 'CL-1000', 32),
    companyName: trimMax(c.companyName.trim() || 'Client', 160),
    industry: trimMax(c.industry ?? '', 120),
    contactPerson: trimMax(c.contactPerson.trim() || 'Contact', 120),
    email: trimMax(c.email ?? '', 160),
    phone: trimMax(c.phone ?? '', 40),
    paymentTermsDays: Math.min(365, Math.max(0, Math.round(safeNumber(c.paymentTermsDays, 30)))),
    feeMethod: c.feeMethod === 'fixed' ? 'fixed' : 'percentage',
    agreedFeeValue: safeNumber(c.agreedFeeValue, 0),
    agreementNotes: trimMax(c.agreementNotes ?? '', 1000),
    createdAt: safeDateStr(c.createdAt, SIMULATION_REFERENCE_DATE),
    serverUpdatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function serializePlacement(uid: string, p: Placement, isCreate: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: safeDocId(p.id, 'plc'),
    ownerId: uid,
    placementCode: safeCodeStr(p.placementCode, 'PL-2026-000', 40),
    clientId: safeDocId(p.clientId, 'cli'),
    candidateName: trimMax(p.candidateName.trim() || 'Candidate', 120),
    roleTitle: trimMax(p.roleTitle.trim() || 'Role', 160),
    department: p.department,
    placementDate: safeDateStr(p.placementDate, SIMULATION_REFERENCE_DATE),
    annualCtc: safeNumber(p.annualCtc, 0),
    feeMethod: p.feeMethod === 'fixed' ? 'fixed' : 'percentage',
    agreedFeeValue: safeNumber(p.agreedFeeValue, 0),
    calculatedFee: safeNumber(p.calculatedFee, 0),
    serverUpdatedAt: serverTimestamp(),
  };
  if (typeof p.notes === 'string' && p.notes.length > 0) {
    payload.notes = trimMax(p.notes, 1000);
  }
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function sanitizeInvoicePayment(p: InvoicePayment): Record<string, unknown> {
  const safeMethod = ALLOWED_INVOICE_METHODS.has(p.method) ? p.method : 'Bank Transfer';
  const out: Record<string, unknown> = {
    id: safeDocId(p.id, 'pay-r'),
    date: safeDateStr(p.date, SIMULATION_REFERENCE_DATE),
    amount: Math.max(1, safeNumber(p.amount, 1)),
    method: safeMethod,
    referenceNumber: trimMax(p.referenceNumber?.trim() || 'REF', 120),
  };
  if (typeof p.notes === 'string' && p.notes.trim().length > 0) {
    out.notes = trimMax(p.notes.trim(), 500);
  }
  return out;
}

function serializeReceivable(
  uid: string,
  inv: ReceivableInvoice,
  isCreate: boolean
): Record<string, unknown> {
  const amount = safeNumber(inv.amount, 0);
  const paidAmount = Math.min(amount, safeNumber(inv.paidAmount, 0));
  const payments = (inv.payments ?? [])
    .filter((p) => Number(p.amount) > 0)
    .slice(0, 50)
    .map(sanitizeInvoicePayment);
  const safeStatus = ALLOWED_INVOICE_STATUSES.has(inv.status) ? inv.status : 'Unpaid';

  const payload: Record<string, unknown> = {
    id: safeDocId(inv.id, 'inv'),
    ownerId: uid,
    invoiceNumber: safeCodeStr(inv.invoiceNumber, 'INV-OR-2026-000', 48),
    clientId: safeDocId(inv.clientId, 'cli'),
    placementId: safeDocId(inv.placementId, 'plc'),
    invoiceDate: safeDateStr(inv.invoiceDate, SIMULATION_REFERENCE_DATE),
    dueDate: safeDateStr(inv.dueDate, SIMULATION_REFERENCE_DATE),
    amount,
    paidAmount,
    status: safeStatus,
    payments,
    serverUpdatedAt: serverTimestamp(),
  };
  if (inv.confirmedAt) {
    payload.confirmedAt = safeDateStr(inv.confirmedAt, SIMULATION_REFERENCE_DATE);
  }
  if (typeof inv.notes === 'string' && inv.notes.length > 0) {
    payload.notes = trimMax(inv.notes, 1000);
  }
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function sanitizePayablePayment(p: PayablePayment): Record<string, unknown> {
  const safeMethod = ALLOWED_PAYABLE_METHODS.has(p.method) ? p.method : 'NEFT';
  return {
    id: safeDocId(p.id, 'pay-p'),
    date: safeDateStr(p.date, SIMULATION_REFERENCE_DATE),
    amount: Math.max(1, safeNumber(p.amount, 1)),
    method: safeMethod,
    referenceNumber: trimMax(p.referenceNumber ?? '', 120),
  };
}

function serializePayable(
  uid: string,
  ap: SupplierPayable,
  isCreate: boolean
): Record<string, unknown> {
  const amount = safeNumber(ap.amount, 0);
  const paidAmount = Math.min(amount, safeNumber(ap.paidAmount, 0));
  const payments = (ap.payments ?? [])
    .filter((p) => Number(p.amount) > 0)
    .slice(0, 50)
    .map(sanitizePayablePayment);
  const safeStatus = ALLOWED_PAYABLE_STATUSES.has(ap.status) ? ap.status : 'Pending';

  const payload: Record<string, unknown> = {
    id: safeDocId(ap.id, 'ap'),
    ownerId: uid,
    voucherNumber: safeCodeStr(ap.voucherNumber, 'VCH-AP-2026-000', 48),
    vendorName: trimMax(ap.vendorName.trim() || 'Vendor', 160),
    vendorInvoiceNo: trimMax(ap.vendorInvoiceNo.trim() || 'INV', 64),
    category: ap.category,
    department: ap.department,
    invoiceDate: safeDateStr(ap.invoiceDate, SIMULATION_REFERENCE_DATE),
    dueDate: safeDateStr(ap.dueDate, SIMULATION_REFERENCE_DATE),
    amount,
    paidAmount,
    status: safeStatus,
    payments,
    description: trimMax(ap.description ?? '', 1000),
    serverUpdatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function serializeExpense(
  uid: string,
  exp: ExpenseRecord,
  isCreate: boolean,
  validClientIds?: Set<string>,
  validPlacementIds?: Set<string>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: safeDocId(exp.id, 'exp'),
    ownerId: uid,
    expenseCode: safeCodeStr(exp.expenseCode, 'EXP-2612-00', 48),
    date: safeDateStr(exp.date, SIMULATION_REFERENCE_DATE),
    category: exp.category,
    department: exp.department,
    vendorOrPayee: trimMax(exp.vendorOrPayee.trim() || 'Payee', 160),
    description: trimMax(exp.description.trim() || 'Expense', 1000),
    amount: safeNumber(exp.amount, 0),
    serverUpdatedAt: serverTimestamp(),
  };

  if (exp.allocatedClientId && (!validClientIds || validClientIds.has(exp.allocatedClientId))) {
    payload.allocatedClientId = safeDocId(exp.allocatedClientId, 'cli');
  }
  if (
    exp.allocatedPlacementId &&
    (!validPlacementIds || validPlacementIds.has(exp.allocatedPlacementId))
  ) {
    payload.allocatedPlacementId = safeDocId(exp.allocatedPlacementId, 'plc');
  }
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function serializeBudget(
  uid: string,
  b: DepartmentBudget,
  isCreate: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: safeDocId(b.id, 'bud'),
    ownerId: uid,
    department: b.department,
    fiscalPeriod: trimMax(b.fiscalPeriod || 'H2 2026', 80),
    allocatedBudget: safeNumber(b.allocatedBudget, 0),
    owner: trimMax(b.owner.trim() || 'Owner', 120),
    notes: trimMax(b.notes ?? '', 1000),
    serverUpdatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.serverCreatedAt = serverTimestamp();
  }
  return payload;
}

function deserializeClient(data: DocumentData): Client {
  return {
    id: String(data.id),
    code: String(data.code),
    companyName: String(data.companyName),
    industry: String(data.industry ?? ''),
    contactPerson: String(data.contactPerson ?? ''),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    paymentTermsDays: Number(data.paymentTermsDays ?? 30),
    feeMethod: data.feeMethod === 'fixed' ? 'fixed' : 'percentage',
    agreedFeeValue: Number(data.agreedFeeValue ?? 0),
    agreementNotes: String(data.agreementNotes ?? ''),
    createdAt: String(data.createdAt ?? SIMULATION_REFERENCE_DATE),
  };
}

function deserializePlacement(data: DocumentData): Placement {
  const out: Placement = {
    id: String(data.id),
    placementCode: String(data.placementCode),
    clientId: String(data.clientId),
    candidateName: String(data.candidateName),
    roleTitle: String(data.roleTitle),
    department: data.department,
    placementDate: String(data.placementDate),
    annualCtc: Number(data.annualCtc ?? 0),
    feeMethod: data.feeMethod === 'fixed' ? 'fixed' : 'percentage',
    agreedFeeValue: Number(data.agreedFeeValue ?? 0),
    calculatedFee: Number(data.calculatedFee ?? 0),
  };
  if (typeof data.notes === 'string') {
    out.notes = data.notes;
  }
  return out;
}

function deserializeReceivable(data: DocumentData): ReceivableInvoice {
  const out: ReceivableInvoice = {
    id: String(data.id),
    invoiceNumber: String(data.invoiceNumber),
    clientId: String(data.clientId),
    placementId: String(data.placementId),
    invoiceDate: String(data.invoiceDate),
    dueDate: String(data.dueDate),
    amount: Number(data.amount ?? 0),
    paidAmount: Number(data.paidAmount ?? 0),
    status: data.status,
    payments: Array.isArray(data.payments)
      ? (data.payments as InvoicePayment[]).map((p) => ({
          id: String(p.id),
          date: String(p.date),
          amount: Number(p.amount),
          method: p.method,
          referenceNumber: String(p.referenceNumber ?? ''),
          ...(p.notes ? { notes: String(p.notes) } : {}),
        }))
      : [],
  };
  if (typeof data.confirmedAt === 'string') {
    out.confirmedAt = data.confirmedAt;
  }
  if (typeof data.notes === 'string') {
    out.notes = data.notes;
  }
  return out;
}

function deserializePayable(data: DocumentData): SupplierPayable {
  return {
    id: String(data.id),
    voucherNumber: String(data.voucherNumber),
    vendorName: String(data.vendorName),
    vendorInvoiceNo: String(data.vendorInvoiceNo),
    category: data.category,
    department: data.department,
    invoiceDate: String(data.invoiceDate),
    dueDate: String(data.dueDate),
    amount: Number(data.amount ?? 0),
    paidAmount: Number(data.paidAmount ?? 0),
    status: data.status,
    payments: Array.isArray(data.payments) ? (data.payments as PayablePayment[]) : [],
    description: String(data.description ?? ''),
  };
}

function deserializeExpense(data: DocumentData): ExpenseRecord {
  const out: ExpenseRecord = {
    id: String(data.id),
    expenseCode: String(data.expenseCode),
    date: String(data.date),
    category: data.category,
    department: data.department,
    vendorOrPayee: String(data.vendorOrPayee),
    description: String(data.description),
    amount: Number(data.amount ?? 0),
  };
  if (typeof data.allocatedClientId === 'string' && data.allocatedClientId) {
    out.allocatedClientId = data.allocatedClientId;
  }
  if (typeof data.allocatedPlacementId === 'string' && data.allocatedPlacementId) {
    out.allocatedPlacementId = data.allocatedPlacementId;
  }
  return out;
}

function deserializeBudget(data: DocumentData): DepartmentBudget {
  return {
    id: String(data.id),
    department: data.department,
    fiscalPeriod: String(data.fiscalPeriod),
    allocatedBudget: Number(data.allocatedBudget ?? 0),
    owner: String(data.owner),
    notes: String(data.notes ?? ''),
  };
}

async function commitInChunks(
  ops: Array<{ refPath: [string, string, string, string]; data: Record<string, unknown> }>,
  errorPath: string
): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(doc(db, ...op.refPath), op.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, errorPath);
    }
  }
}

function readLocalStorageState(localStorageKey: string): FinanceState | null {
  try {
    const raw = localStorage.getItem(localStorageKey);
    if (!raw) return null;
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
  } catch {
    // Ignore malformed localStorage
  }
  return null;
}

async function fetchWorkspaceCollections(uid: string): Promise<FinanceState> {
  const fetchSubcollection = async <T,>(
    subName: string,
    mapper: (d: DocumentData) => T
  ): Promise<T[]> => {
    const colPath = `workspaces/${uid}/${subName}`;
    try {
      const q = query(
        collection(db, 'workspaces', uid, subName),
        where('ownerId', '==', uid),
        limit(MAX_DOCS_PER_COLLECTION)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapper(d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [clients, placements, receivables, payables, expenses, budgets] = await Promise.all([
    fetchSubcollection('clients', deserializeClient),
    fetchSubcollection('placements', deserializePlacement),
    fetchSubcollection('receivables', deserializeReceivable),
    fetchSubcollection('payables', deserializePayable),
    fetchSubcollection('expenses', deserializeExpense),
    fetchSubcollection('budgets', deserializeBudget),
  ]);

  return {
    clients: sortByCode(clients, (c) => c.code),
    placements: sortByCode(placements, (p) => p.placementCode),
    receivables: sortByCode(receivables, (r) => r.invoiceNumber),
    payables: sortByCode(payables, (p) => p.voucherNumber),
    expenses: sortByCode(expenses, (e) => e.expenseCode),
    budgets: sortByCode(budgets, (b) => b.id),
  };
}

function sortByCode<T>(items: T[], getCode: (item: T) => string): T[] {
  return [...items].sort((a, b) => getCode(a).localeCompare(getCode(b)));
}

export async function loadAndSyncWorkspaceData(
  uid: string,
  localStorageKey: string
): Promise<FinanceState> {
  const workspaceRef = doc(db, 'workspaces', uid);
  const workspacePath = `workspaces/${uid}`;
  let workspaceSnap;
  try {
    workspaceSnap = await getDoc(workspaceRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  if (!workspaceSnap.exists()) {
    try {
      await setDoc(workspaceRef, {
        ownerId: uid,
        seeded: false,
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, workspacePath);
    }
  }

  const remote = await fetchWorkspaceCollections(uid);
  const needsInitialSeed = !workspaceSnap.exists() || workspaceSnap.data()?.seeded !== true;

  const localState = readLocalStorageState(localStorageKey);
  const migrationDoneKey = `finora_cloud_migrated_${uid}`;
  const alreadyMigratedThisOrigin = (() => {
    try {
      return localStorage.getItem(migrationDoneKey) === '1';
    } catch {
      return false;
    }
  })();

  if (needsInitialSeed) {
    // First-ever cloud setup (or resuming interrupted seed): preserve full localStorage dataset if present
    // (including CL-1009, PL-2026-013, INV-OR-2026-013), otherwise seed the baseline ORANE synthetic dataset once.
    const initialSource = localState ?? SYNTHETIC_FINANCE_DATA;
    await writeMissingDatasetInOrder(uid, remote, initialSource);
    if (localState) {
      await mergeMissingInvoicePayments(uid, remote.receivables, localState.receivables);
    }
    try {
      await updateDoc(workspaceRef, { seeded: true, serverUpdatedAt: serverTimestamp() });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, workspacePath);
    }
    try {
      localStorage.setItem(migrationDoneKey, '1');
    } catch {
      // Ignore storage quota issues
    }
    return fetchWorkspaceCollections(uid);
  }

  // Non-destructive merge: if this browser origin has local records (e.g. Preview localStorage)
  // that haven't been synced to this cloud workspace yet, merge missing records & payment tranches safely.
  if (localState && !alreadyMigratedThisOrigin) {
    const wroteAnything = await writeMissingDatasetInOrder(uid, remote, localState);
    await mergeMissingInvoicePayments(uid, remote.receivables, localState.receivables);
    if (wroteAnything) {
      try {
        await updateDoc(workspaceRef, { seeded: true, serverUpdatedAt: serverTimestamp() });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, workspacePath);
      }
    }
    try {
      localStorage.setItem(migrationDoneKey, '1');
    } catch {
      // Ignore storage quota issues
    }
    return fetchWorkspaceCollections(uid);
  }

  return remote;
}

async function writeMissingDatasetInOrder(
  uid: string,
  remote: FinanceState,
  source: FinanceState
): Promise<boolean> {
  let wroteAny = false;

  const existingClientIds = new Set(remote.clients.map((c) => c.id));
  const existingClientCodes = new Set(remote.clients.map((c) => c.code));
  const clientsToWrite = source.clients.filter(
    (c) => !existingClientIds.has(c.id) && !existingClientCodes.has(c.code)
  );

  // Build maps for resolving code -> id if an item already exists in remote under a different id
  const clientCodeToId = new Map<string, string>();
  remote.clients.forEach((c) => clientCodeToId.set(c.code, c.id));
  clientsToWrite.forEach((c) => clientCodeToId.set(c.code, safeDocId(c.id, 'cli')));

  const validClientIds = new Set<string>([
    ...remote.clients.map((c) => c.id),
    ...clientsToWrite.map((c) => safeDocId(c.id, 'cli')),
  ]);

  if (clientsToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      clientsToWrite.map((c) => {
        const docId = safeDocId(c.id, 'cli');
        return {
          refPath: ['workspaces', uid, 'clients', docId],
          data: serializeClient(uid, { ...c, id: docId }, true),
        };
      }),
      `workspaces/${uid}/clients`
    );
  }

  const existingPlacementIds = new Set(remote.placements.map((p) => p.id));
  const existingPlacementCodes = new Set(remote.placements.map((p) => p.placementCode));
  const sourceClientById = new Map(source.clients.map((c) => [c.id, c]));

  const placementsToWrite = source.placements
    .filter((p) => !existingPlacementIds.has(p.id) && !existingPlacementCodes.has(p.placementCode))
    .map((p) => {
      let resolvedClientId = safeDocId(p.clientId, 'cli');
      if (!validClientIds.has(resolvedClientId)) {
        const localClient = sourceClientById.get(p.clientId);
        if (localClient && clientCodeToId.has(localClient.code)) {
          resolvedClientId = clientCodeToId.get(localClient.code)!;
        }
      }
      return { ...p, clientId: resolvedClientId };
    })
    .filter((p) => validClientIds.has(p.clientId));

  const validPlacementIds = new Set<string>([
    ...remote.placements.map((p) => p.id),
    ...placementsToWrite.map((p) => safeDocId(p.id, 'plc')),
  ]);

  if (placementsToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      placementsToWrite.map((p) => {
        const docId = safeDocId(p.id, 'plc');
        return {
          refPath: ['workspaces', uid, 'placements', docId],
          data: serializePlacement(uid, { ...p, id: docId }, true),
        };
      }),
      `workspaces/${uid}/placements`
    );
  }

  const placementCodeToId = new Map<string, string>();
  remote.placements.forEach((p) => placementCodeToId.set(p.placementCode, p.id));
  placementsToWrite.forEach((p) => placementCodeToId.set(p.placementCode, safeDocId(p.id, 'plc')));
  const sourcePlacementById = new Map(source.placements.map((p) => [p.id, p]));

  const existingInvoiceIds = new Set(remote.receivables.map((r) => r.id));
  const existingInvoiceNumbers = new Set(remote.receivables.map((r) => r.invoiceNumber));
  const receivablesToWrite = source.receivables
    .filter((r) => !existingInvoiceIds.has(r.id) && !existingInvoiceNumbers.has(r.invoiceNumber))
    .map((r) => {
      let resolvedClientId = safeDocId(r.clientId, 'cli');
      if (!validClientIds.has(resolvedClientId)) {
        const lc = sourceClientById.get(r.clientId);
        if (lc && clientCodeToId.has(lc.code)) {
          resolvedClientId = clientCodeToId.get(lc.code)!;
        }
      }
      let resolvedPlacementId = safeDocId(r.placementId, 'plc');
      if (!validPlacementIds.has(resolvedPlacementId)) {
        const lp = sourcePlacementById.get(r.placementId);
        if (lp && placementCodeToId.has(lp.placementCode)) {
          resolvedPlacementId = placementCodeToId.get(lp.placementCode)!;
        }
      }
      return { ...r, clientId: resolvedClientId, placementId: resolvedPlacementId };
    })
    .filter((r) => validClientIds.has(r.clientId) && validPlacementIds.has(r.placementId));

  if (receivablesToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      receivablesToWrite.map((r) => {
        const docId = safeDocId(r.id, 'inv');
        return {
          refPath: ['workspaces', uid, 'receivables', docId],
          data: serializeReceivable(uid, { ...r, id: docId }, true),
        };
      }),
      `workspaces/${uid}/receivables`
    );
  }

  const existingPayableIds = new Set(remote.payables.map((ap) => ap.id));
  const existingVoucherNos = new Set(remote.payables.map((ap) => ap.voucherNumber));
  const payablesToWrite = source.payables.filter(
    (ap) => !existingPayableIds.has(ap.id) && !existingVoucherNos.has(ap.voucherNumber)
  );
  if (payablesToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      payablesToWrite.map((ap) => {
        const docId = safeDocId(ap.id, 'ap');
        return {
          refPath: ['workspaces', uid, 'payables', docId],
          data: serializePayable(uid, { ...ap, id: docId }, true),
        };
      }),
      `workspaces/${uid}/payables`
    );
  }

  const existingExpenseIds = new Set(remote.expenses.map((e) => e.id));
  const existingExpenseCodes = new Set(remote.expenses.map((e) => e.expenseCode));
  const expensesToWrite = source.expenses.filter(
    (e) => !existingExpenseIds.has(e.id) && !existingExpenseCodes.has(e.expenseCode)
  );
  if (expensesToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      expensesToWrite.map((e) => {
        const docId = safeDocId(e.id, 'exp');
        return {
          refPath: ['workspaces', uid, 'expenses', docId],
          data: serializeExpense(
            uid,
            { ...e, id: docId },
            true,
            validClientIds,
            validPlacementIds
          ),
        };
      }),
      `workspaces/${uid}/expenses`
    );
  }

  const existingBudgetIds = new Set(remote.budgets.map((b) => b.id));
  const existingBudgetDepts = new Set(remote.budgets.map((b) => b.department));
  const budgetsToWrite = source.budgets.filter(
    (b) => !existingBudgetIds.has(b.id) && !existingBudgetDepts.has(b.department)
  );
  if (budgetsToWrite.length > 0) {
    wroteAny = true;
    await commitInChunks(
      budgetsToWrite.map((b) => {
        const docId = safeDocId(b.id, 'bud');
        return {
          refPath: ['workspaces', uid, 'budgets', docId],
          data: serializeBudget(uid, { ...b, id: docId }, true),
        };
      }),
      `workspaces/${uid}/budgets`
    );
  }

  return wroteAny;
}

async function mergeMissingInvoicePayments(
  uid: string,
  remoteReceivables: ReceivableInvoice[],
  localReceivables: ReceivableInvoice[]
): Promise<void> {
  const remoteByNumber = new Map(remoteReceivables.map((r) => [r.invoiceNumber, r]));
  for (const localInv of localReceivables) {
    const remoteInv = remoteByNumber.get(localInv.invoiceNumber);
    if (!remoteInv) continue;
    if (localInv.paidAmount <= remoteInv.paidAmount) continue;

    const existingPaymentIds = new Set(remoteInv.payments.map((p) => p.id));
    const newPayments = localInv.payments.filter((p) => !existingPaymentIds.has(p.id));
    if (newPayments.length === 0) continue;

    let runningPaid = remoteInv.paidAmount;
    let runningPayments = [...remoteInv.payments];
    for (const p of newPayments) {
      if (runningPaid + p.amount > remoteInv.amount) continue;
      runningPaid += p.amount;
      runningPayments = [...runningPayments, p];
      const nextStatus =
        runningPaid >= remoteInv.amount
          ? 'Paid'
          : runningPaid > 0
          ? 'Partially Paid'
          : remoteInv.status;
      const invPath = `workspaces/${uid}/receivables/${remoteInv.id}`;
      try {
        await updateDoc(doc(db, 'workspaces', uid, 'receivables', remoteInv.id), {
          paidAmount: runningPaid,
          status: nextStatus,
          payments: runningPayments.slice(0, 50).map(sanitizeInvoicePayment),
          serverUpdatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, invPath);
      }
    }
  }
}

export function subscribeToWorkspaceCollections(
  uid: string,
  onCollectionUpdate: <K extends keyof FinanceState>(key: K, items: FinanceState[K]) => void
): () => void {
  const unsubs: Array<() => void> = [];

  const attach = <T, K extends keyof FinanceState>(
    subName: string,
    stateKey: K,
    mapper: (d: DocumentData) => T,
    getCode: (item: T) => string
  ) => {
    const colPath = `workspaces/${uid}/${subName}`;
    const q = query(
      collection(db, 'workspaces', uid, subName),
      where('ownerId', '==', uid),
      limit(MAX_DOCS_PER_COLLECTION)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = sortByCode(
          snap.docs.map((d) => mapper(d.data())),
          getCode
        );
        onCollectionUpdate(stateKey, items as unknown as FinanceState[K]);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );
    unsubs.push(unsub);
  };

  attach('clients', 'clients', deserializeClient, (c) => c.code);
  attach('placements', 'placements', deserializePlacement, (p) => p.placementCode);
  attach('receivables', 'receivables', deserializeReceivable, (r) => r.invoiceNumber);
  attach('payables', 'payables', deserializePayable, (p) => p.voucherNumber);
  attach('expenses', 'expenses', deserializeExpense, (e) => e.expenseCode);
  attach('budgets', 'budgets', deserializeBudget, (b) => b.id);

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function persistClientCreate(uid: string, client: Client): Promise<void> {
  const path = `workspaces/${uid}/clients/${client.id}`;
  try {
    await setDoc(doc(db, 'workspaces', uid, 'clients', client.id), serializeClient(uid, client, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistClientUpdate(
  uid: string,
  id: string,
  updates: Partial<Omit<Client, 'id' | 'code'>>
): Promise<void> {
  const path = `workspaces/${uid}/clients/${id}`;
  const patch: Record<string, unknown> = { serverUpdatedAt: serverTimestamp() };
  if (updates.companyName !== undefined) patch.companyName = trimMax(updates.companyName.trim() || 'Client', 160);
  if (updates.industry !== undefined) patch.industry = trimMax(updates.industry, 120);
  if (updates.contactPerson !== undefined) patch.contactPerson = trimMax(updates.contactPerson.trim() || 'Contact', 120);
  if (updates.email !== undefined) patch.email = trimMax(updates.email, 160);
  if (updates.phone !== undefined) patch.phone = trimMax(updates.phone, 40);
  if (updates.paymentTermsDays !== undefined) {
    patch.paymentTermsDays = Math.min(365, Math.max(0, Math.round(safeNumber(updates.paymentTermsDays, 30))));
  }
  if (updates.feeMethod !== undefined) patch.feeMethod = updates.feeMethod;
  if (updates.agreedFeeValue !== undefined) patch.agreedFeeValue = safeNumber(updates.agreedFeeValue, 0);
  if (updates.agreementNotes !== undefined) patch.agreementNotes = trimMax(updates.agreementNotes, 1000);

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'clients', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistPlacementCreate(uid: string, placement: Placement): Promise<void> {
  const path = `workspaces/${uid}/placements/${placement.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', uid, 'placements', placement.id),
      serializePlacement(uid, placement, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistReceivableCreate(uid: string, invoice: ReceivableInvoice): Promise<void> {
  const path = `workspaces/${uid}/receivables/${invoice.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', uid, 'receivables', invoice.id),
      serializeReceivable(uid, invoice, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistReceivableConfirm(
  uid: string,
  invoice: ReceivableInvoice
): Promise<void> {
  const path = `workspaces/${uid}/receivables/${invoice.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'receivables', invoice.id), {
      status: invoice.status,
      confirmedAt: safeDateStr(invoice.confirmedAt, SIMULATION_REFERENCE_DATE),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistReceivablePayment(
  uid: string,
  invoice: ReceivableInvoice
): Promise<void> {
  const path = `workspaces/${uid}/receivables/${invoice.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'receivables', invoice.id), {
      paidAmount: Math.min(invoice.amount, safeNumber(invoice.paidAmount, 0)),
      status: invoice.status,
      payments: invoice.payments.slice(0, 50).map(sanitizeInvoicePayment),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistPayableCreate(uid: string, payable: SupplierPayable): Promise<void> {
  const path = `workspaces/${uid}/payables/${payable.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', uid, 'payables', payable.id),
      serializePayable(uid, payable, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistPayablePayment(uid: string, payable: SupplierPayable): Promise<void> {
  const path = `workspaces/${uid}/payables/${payable.id}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'payables', payable.id), {
      paidAmount: Math.min(payable.amount, safeNumber(payable.paidAmount, 0)),
      status: payable.status,
      payments: payable.payments.slice(0, 50).map(sanitizePayablePayment),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistExpenseCreate(uid: string, expense: ExpenseRecord): Promise<void> {
  const path = `workspaces/${uid}/expenses/${expense.id}`;
  try {
    await setDoc(
      doc(db, 'workspaces', uid, 'expenses', expense.id),
      serializeExpense(uid, expense, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistExpenseUpdate(
  uid: string,
  id: string,
  updates: Partial<Omit<ExpenseRecord, 'id' | 'expenseCode'>>
): Promise<void> {
  const path = `workspaces/${uid}/expenses/${id}`;
  const patch: Record<string, unknown> = { serverUpdatedAt: serverTimestamp() };
  if (updates.date !== undefined) patch.date = safeDateStr(updates.date, SIMULATION_REFERENCE_DATE);
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.department !== undefined) patch.department = updates.department;
  if (updates.vendorOrPayee !== undefined) patch.vendorOrPayee = trimMax(updates.vendorOrPayee.trim() || 'Payee', 160);
  if (updates.description !== undefined) patch.description = trimMax(updates.description.trim() || 'Expense', 1000);
  if (updates.amount !== undefined) patch.amount = safeNumber(updates.amount, 0);
  if ('allocatedClientId' in updates) {
    patch.allocatedClientId = updates.allocatedClientId
      ? safeDocId(updates.allocatedClientId, 'cli')
      : deleteField();
  }
  if ('allocatedPlacementId' in updates) {
    patch.allocatedPlacementId = updates.allocatedPlacementId
      ? safeDocId(updates.allocatedPlacementId, 'plc')
      : deleteField();
  }

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'expenses', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistExpenseDelete(uid: string, id: string): Promise<void> {
  const path = `workspaces/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistBudgetUpdate(
  uid: string,
  id: string,
  updates: Partial<Pick<DepartmentBudget, 'allocatedBudget' | 'owner' | 'notes'>>
): Promise<void> {
  const path = `workspaces/${uid}/budgets/${id}`;
  const patch: Record<string, unknown> = { serverUpdatedAt: serverTimestamp() };
  if (updates.allocatedBudget !== undefined) {
    patch.allocatedBudget = safeNumber(updates.allocatedBudget, 0);
  }
  if (updates.owner !== undefined) {
    patch.owner = trimMax(updates.owner.trim() || 'Owner', 120);
  }
  if (updates.notes !== undefined) {
    patch.notes = trimMax(updates.notes, 1000);
  }

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'budgets', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetWorkspaceToSynthetic(
  uid: string,
  syntheticData: FinanceState
): Promise<void> {
  const subcollections = ['receivables', 'payables', 'expenses', 'budgets', 'placements', 'clients'] as const;

  for (const subName of subcollections) {
    const colPath = `workspaces/${uid}/${subName}`;
    try {
      const q = query(
        collection(db, 'workspaces', uid, subName),
        where('ownerId', '==', uid),
        limit(MAX_DOCS_PER_COLLECTION)
      );
      const snap = await getDocs(q);
      for (let i = 0; i < snap.docs.length; i += BATCH_CHUNK_SIZE) {
        const chunk = snap.docs.slice(i, i + BATCH_CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colPath);
    }
  }

  const emptyRemote: FinanceState = {
    clients: [],
    placements: [],
    receivables: [],
    payables: [],
    expenses: [],
    budgets: [],
  };
  await writeMissingDatasetInOrder(uid, emptyRemote, syntheticData);
  const workspacePath = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      seeded: true,
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, workspacePath);
  }
}
