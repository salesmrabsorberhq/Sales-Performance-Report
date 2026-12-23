# Security Specification (Payload-First Security TDD)

## 1. Data Invariants
1. Every document write or protected read requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **PII Isolation (`staffDirectory`)**: `staffDirectory/{entryId}` stores staff Gmail addresses (`email`). Only the Head of Sales admin (`sales.mrabsorberhq@gmail.com` or registered `/admins/{uid}`) may read/list all entries; standard staff may ONLY `get` or `list` entries whose `email` strictly equals their verified `request.auth.token.email.lower()`.
3. **Privilege Escalation Prevention**: A non-admin staff member creating their own Gmail link MUST have `role == 'staff'`, `email == request.auth.token.email.lower()`, and `updatedByUid == request.auth.uid`, and can NEVER self-promote to `head_of_sales` or write to `/admins/{uid}` or `/appSettings/{settingId}`.
4. **Immutable Audit Fields & Server Timestamps**: `createdAt` must equal `request.time` on `create` and remain immutable (`incoming().createdAt == existing().createdAt`) on `update`; `updatedAt` must equal `request.time` on both `create` and `update`.
5. **Strict Keys & Bounds**: Every entity checks `keys().hasAll(...)` + `keys().hasOnly(...)`, regex-validates document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and caps every string/array size.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Write**: `create /staffDirectory/hanif_at_gmail_com` with `auth = null`.
2. **Unverified Email Spoof**: `create /staffDirectory/sales_mrabsorberhq_at_gmail_com` with `email_verified: false` claiming `sales.mrabsorberhq@gmail.com`.
3. **Self-Promotion to Head of Sales**: Non-admin staff creates `staffDirectory` entry with `role: 'head_of_sales'`.
4. **Shadow Ghost Field Injection**: Admin or staff submits `{ ..., isSuperAdmin: true }` in `staffDirectory` (`hasOnly` rejects).
5. **Oversized Document ID Poisoning**: Document ID of 200 characters or invalid chars (`../admin`) on `/staffDirectory/{entryId}`.
6. **Cross-User Gmail Binding**: Staff A (`ali@gmail.com`) attempts to create or update mapping for `baba@gmail.com`.
7. **Privilege Escalation on Update**: Staff updates their own doc changing `role` from `'staff'` to `'head_of_sales'` (`affectedKeys().hasOnly(['staffName', 'updatedByUid', 'updatedAt'])` rejects).
8. **Forged Timestamp Backdating**: Write attempts to pass client `Date` in `createdAt` or `updatedAt` instead of `request.time`.
9. **Immutable `createdAt` Mutation**: Update attempts to alter `createdAt`.
10. **PII Directory Scraping**: Non-admin staff sends unconstrained `list /staffDirectory` without matching `resource.data.email == request.auth.token.email.lower()`.
11. **Unauthorized Settings Tampering**: Non-admin staff attempts to update `/appSettings/staffDashboardConfig` to disable restrictions.
12. **Admin Registry Injection**: Non-owner attempts to write `/admins/{uid}` to grant themselves admin privileges.
