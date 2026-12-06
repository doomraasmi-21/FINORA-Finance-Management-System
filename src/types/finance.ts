export type FeeMethod = 'fixed' | 'percentage';

export type DepartmentName =
  | 'Executive Search'
  | 'IT & Tech Recruitment'
  | 'BFSI & Finance Hiring'
  | 'Operations & Delivery'
  | 'Corporate Administration';

export type InvoiceStatus =
  | 'Draft'
  | 'Unpaid'
  | 'Pending'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue';

export type PayableStatus =
  | 'Pending'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue';

export type ExpenseCategory =
  | 'Recruitment Advertising'
  | 'Job Portals'
  | 'Salaries'
  | 'Administration'
  | 'Other Operating Costs';

export interface Client {
  id: string;
  code: string;
  companyName: string;
  industry: string;
  contactPerson: string;
  email: string;
  phone: string;
  paymentTermsDays: number;
  feeMethod: FeeMethod;
  agreedFeeValue: number; // Fixed INR amount or Percentage (e.g., 8 for 8%)
  agreementNotes: string;
  createdAt: string;
}

export interface Placement {
  id: string;
  placementCode: string;
  clientId: string;
  candidateName: string;
  roleTitle: string;
  department: DepartmentName;
  placementDate: string; // YYYY-MM-DD
  annualCtc: number; // INR
  feeMethod: FeeMethod;
  agreedFeeValue: number; // Fixed INR or Percentage
  calculatedFee: number; // Derived INR
  notes?: string;
}

export type InvoicePaymentMethod =
  | 'NEFT'
  | 'RTGS'
  | 'UPI'
  | 'Bank Transfer'
  | 'Cash'
  | 'IMPS'
  | 'Cheque'
  | 'UPI Corporate';

export interface InvoicePayment {
  id: string;
  date: string;
  amount: number;
  method: InvoicePaymentMethod;
  referenceNumber: string;
  notes?: string;
}

export interface ReceivableInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  placementId: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  amount: number;
  paidAmount: number;
  status: InvoiceStatus;
  confirmedAt?: string;
  payments: InvoicePayment[];
  notes?: string;
}

export interface PayablePayment {
  id: string;
  date: string;
  amount: number;
  method: 'NEFT' | 'RTGS' | 'Corporate Card' | 'Cheque';
  referenceNumber: string;
}

export interface SupplierPayable {
  id: string;
  voucherNumber: string;
  vendorName: string;
  vendorInvoiceNo: string;
  category: ExpenseCategory;
  department: DepartmentName;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: PayableStatus;
  payments: PayablePayment[];
  description: string;
}

export interface ExpenseRecord {
  id: string;
  expenseCode: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  department: DepartmentName;
  vendorOrPayee: string;
  description: string;
  amount: number;
  allocatedClientId?: string; // Optional direct allocation to a client
  allocatedPlacementId?: string; // Optional direct allocation to a placement
}

export interface DepartmentBudget {
  id: string;
  department: DepartmentName;
  fiscalPeriod: string; // e.g. "FY 2026-27 H1 (Jul-Dec 2026)"
  allocatedBudget: number;
  owner: string;
  notes: string;
}

export interface FinanceState {
  clients: Client[];
  placements: Placement[];
  receivables: ReceivableInvoice[];
  payables: SupplierPayable[];
  expenses: ExpenseRecord[];
  budgets: DepartmentBudget[];
}

export type ModuleId =
  | 'dashboard'
  | 'clients-placements'
  | 'receivables-payables'
  | 'expenses'
  | 'budgets-profitability'
  | 'reports';
