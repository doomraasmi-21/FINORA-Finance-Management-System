/**
 * Phase 0: Payload-First Security Test Suite (Dirty Dozen Adversarial Vectors)
 * Documents and verifies that all 12 adversarial payloads fail against firestore.rules.
 * Run with @firebase/rules-unit-testing when a Firebase Emulator is available.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated client create',
    operation: 'create',
    path: '/workspaces/userA/clients/cli-101',
    auth: null,
    payload: { id: 'cli-101', ownerId: 'userA', code: 'CL-1010', companyName: 'Test' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof attack',
    operation: 'get',
    path: '/workspaces/userA/clients/cli-1',
    auth: { uid: 'attacker', email: 'asmidoomra@gmail.com', email_verified: false },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant PII read on clients',
    operation: 'get',
    path: '/workspaces/userA/clients/cli-1',
    auth: { uid: 'userB', email: 'other@example.com', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Owner spoofing on create',
    operation: 'create',
    path: '/workspaces/userA/clients/cli-spoof',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'cli-spoof', ownerId: 'userB', code: 'CL-9999', companyName: 'Spoof Corp' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection',
    operation: 'create',
    path: '/workspaces/userA/clients/cli-ghost',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'cli-ghost',
      ownerId: 'userA',
      code: 'CL-9998',
      companyName: 'Ghost Corp',
      isVerified: true,
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID poisoning / oversized document ID',
    operation: 'create',
    path: `/workspaces/userA/clients/${'x'.repeat(200)}`,
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'x'.repeat(200), ownerId: 'userA' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned placement without valid clientId',
    operation: 'create',
    path: '/workspaces/userA/placements/plc-orphan',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'plc-orphan', ownerId: 'userA', clientId: 'cli-nonexistent' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned invoice without valid placementId',
    operation: 'create',
    path: '/workspaces/userA/receivables/inv-orphan',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'inv-orphan', ownerId: 'userA', clientId: 'cli-1', placementId: 'plc-missing' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client timestamp forgery on serverCreatedAt',
    operation: 'create',
    path: '/workspaces/userA/budgets/bud-1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'bud-1',
      ownerId: 'userA',
      department: 'Executive Search',
      fiscalPeriod: 'H2 2026',
      allocatedBudget: 100000,
      owner: 'Owner',
      notes: 'Note',
      serverCreatedAt: '2020-01-01T00:00:00Z',
      serverUpdatedAt: '2020-01-01T00:00:00Z',
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal state violation (paying a Draft or Paid invoice)',
    operation: 'update',
    path: '/workspaces/userA/receivables/inv-1',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { paidAmount: 50000, status: 'Paid' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Overpayment / amount tampering on invoice payment',
    operation: 'update',
    path: '/workspaces/userA/receivables/inv-9',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { amount: 1, paidAmount: 999999, status: 'Paid' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded array / oversized string payload bloat',
    operation: 'create',
    path: '/workspaces/userA/receivables/inv-bloat',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      id: 'inv-bloat',
      ownerId: 'userA',
      notes: 'A'.repeat(5000),
      payments: new Array(60).fill({
        id: 'p1',
        date: '2026-12-01',
        amount: 10,
        method: 'NEFT',
        referenceNumber: 'REF1',
      }),
    },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
