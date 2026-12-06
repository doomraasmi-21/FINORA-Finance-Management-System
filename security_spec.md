# FINORA Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Workspace Isolation**: Every finance record (`Client`, `Placement`, `ReceivableInvoice`, `SupplierPayable`, `ExpenseRecord`, `DepartmentBudget`) belongs to a `/workspaces/{ownerId}` document where `ownerId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. **Relational Integrity**:
   - A `Placement` cannot be created unless its `clientId` exists in `/workspaces/{ownerId}/clients/{clientId}`.
   - A `ReceivableInvoice` cannot be created unless both its `clientId` and `placementId` exist under `/workspaces/{ownerId}`.
   - An `ExpenseRecord` with `allocatedClientId` or `allocatedPlacementId` cannot be created unless those referenced records exist under `/workspaces/{ownerId}`.
3. **Immutable Audit & Identity Fields**: `id`, `ownerId`, `code`/`placementCode`/`invoiceNumber`/`voucherNumber`/`expenseCode`, and `serverCreatedAt` cannot be modified after creation. `serverCreatedAt` and `serverUpdatedAt` must equal `request.time`.
4. **Invoice & Payable State Machine**:
   - A `Draft` invoice can transition only via confirmation (`status` becomes `Unpaid` or `Overdue`, setting `confirmedAt`).
   - Payments cannot be recorded on a `Draft` invoice or an already `Paid` invoice (unless overridden by verified bootstrapped admin), and `paidAmount` can never exceed `amount`.
   - Payment arrays are strictly bounded (`payments.size() <= 50`).
5. **Strict Keys & Size Bounds**: Every collection enforces `keys().hasAll(...)` + `keys().hasOnly(...)` on create, action-specific `affectedKeys().hasOnly(...)` on update, and `.size()` bounds on every string and array.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating a client without `request.auth`. -> `PERMISSION_DENIED`
2. **Unverified Email Spoof**: Creating or reading with `email_verified: false` even if `email == 'asmidoomra@gmail.com'`. -> `PERMISSION_DENIED`
3. **Cross-Tenant PII Read**: Authenticated User B attempting `get` or `list` on `/workspaces/{userA}/clients/{clientId}` (contains email/phone). -> `PERMISSION_DENIED`
4. **Owner Spoofing on Create**: User A creating a client inside `/workspaces/{userA}/clients/cli-bad` with `ownerId: userB`. -> `PERMISSION_DENIED`
5. **Shadow / Ghost Field Injection**: Creating a client or updating an invoice with an extra field (`isVerified: true` or `adminOverride: true`). -> `PERMISSION_DENIED`
6. **ID Poisoning / Resource Exhaustion**: Attempting `create` or `get` with a 1,500-character document ID or invalid characters (`../bad`). -> `PERMISSION_DENIED`
7. **Orphaned Placement**: Creating a placement referencing a non-existent `clientId: 'cli-nonexistent'`. -> `PERMISSION_DENIED`
8. **Orphaned Invoice**: Creating an invoice referencing a non-existent `placementId: 'plc-nonexistent'`. -> `PERMISSION_DENIED`
9. **Client Timestamp Forgery**: Creating a record with `serverCreatedAt` set to a forged past Date instead of `serverTimestamp()` (`request.time`). -> `PERMISSION_DENIED`
10. **Terminal State Violation**: Updating a `ReceivableInvoice` whose status is already `Paid` by a non-admin user, or paying a `Draft` invoice directly. -> `PERMISSION_DENIED`
11. **Overpayment / Amount Tampering**: Updating a receivable payment with `paidAmount > amount` or altering `amount` during a payment update. -> `PERMISSION_DENIED`
12. **Unbounded Array / Payload Bloat**: Writing an invoice with `payments.size() > 50` or a 10,000-char `notes` string. -> `PERMISSION_DENIED`
