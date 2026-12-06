import { FeeMethod, InvoiceStatus, PayableStatus } from '../types/finance';

export const SIMULATION_REFERENCE_DATE = '2026-12-02';

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatCompactINR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  }
  return formatINR(amount);
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7); // YYYY-MM
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function calculatePlacementFee(
  annualCtc: number,
  feeMethod: FeeMethod,
  agreedFeeValue: number
): number {
  const safeCtc = Math.max(0, Number(annualCtc) || 0);
  const safeVal = Math.max(0, Number(agreedFeeValue) || 0);
  if (feeMethod === 'fixed') {
    return Math.round(safeVal);
  }
  return Math.round((safeCtc * safeVal) / 100);
}

export function formatFeeFormula(
  annualCtc: number,
  feeMethod: FeeMethod,
  agreedFeeValue: number,
  calculatedFee: number
): string {
  if (feeMethod === 'fixed') {
    return `Fixed Agreement Fee = ${formatINR(calculatedFee)}`;
  }
  return `Annual CTC (${formatINR(annualCtc)}) × ${agreedFeeValue}% = ${formatINR(calculatedFee)}`;
}

export function resolveInvoiceStatus(
  currentStatus: InvoiceStatus,
  amount: number,
  paidAmount: number,
  dueDate: string,
  referenceDate: string = SIMULATION_REFERENCE_DATE
): InvoiceStatus {
  if (currentStatus === 'Draft') return 'Draft';
  const remaining = Math.max(0, amount - paidAmount);
  if (remaining === 0 && amount > 0) return 'Paid';
  if (paidAmount > 0 && remaining > 0) {
    return 'Partially Paid';
  }
  return dueDate < referenceDate ? 'Overdue' : 'Unpaid';
}

export function resolvePayableStatus(
  amount: number,
  paidAmount: number,
  dueDate: string,
  referenceDate: string = SIMULATION_REFERENCE_DATE
): PayableStatus {
  const remaining = Math.max(0, amount - paidAmount);
  if (remaining === 0 && amount > 0) return 'Paid';
  if (paidAmount > 0 && remaining > 0) {
    return dueDate < referenceDate ? 'Overdue' : 'Partially Paid';
  }
  return dueDate < referenceDate ? 'Overdue' : 'Pending';
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
