# Security Specification — Learn to Code Firestore Rules

## 1. Data Invariants

1. **Strict Ownership Isolation**: Every `/users/{userId}` document and `/users/{userId}/lessonProgress/{lessonId}` document belongs exclusively to `request.auth.uid == userId`. No user can read, list, create, update, or delete another user's progress.
2. **No User Enumeration**: Listing `/users` is unconditionally denied (`allow list: if false`).
3. **Verified Identity Required**: All write operations require an authenticated user with `request.auth.token.email_verified == true`.
4. **Parent Existence (Master Gate)**: A `lessonProgress` document cannot be created or accessed unless its parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
5. **Immutable Identity & Timestamps**: `ownerId`, `lessonId`, and `createdAt` can never be mutated after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: Every string has an explicit `.size()` ceiling, every array (`done`) is capped at 150 entries with element-type checking, and every map (`introOpen`, `answers`) has key count caps. No arbitrary shadow fields are permitted (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Unauthenticated Read/Write**: `GET /users/alice` or `SET /users/alice` with `request.auth == null`.
2. **Cross-User Profile Read**: Authenticated `bob` calls `GET /users/alice`.
3. **User Collection Enumeration**: Authenticated `bob` calls `LIST /users`.
4. **Identity Spoofing on Create**: Authenticated `bob` creates `/users/bob` with `{ ownerId: "alice", ... }`.
5. **Shadow Field Injection (Create)**: Authenticated `alice` creates `/users/alice` with an extra field `{ isAdmin: true }`.
6. **Shadow Update Injection**: Authenticated `alice` updates `/users/alice` with `{ streak: 5, role: "superadmin", updatedAt: serverTimestamp() }`.
7. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to write `/users/unverified`.
8. **Immutable Field Tampering**: Authenticated `alice` updates `/users/alice` attempting to change `ownerId` or `createdAt`.
9. **Client Timestamp Forgery**: Authenticated `alice` creates `/users/alice` with a backdated client timestamp instead of `request.time`.
10. **Path ID Poisoning**: Authenticated `alice` attempts to create `/users/alice/lessonProgress/a*200` (exceeding 128 chars or containing invalid symbols).
11. **Denial-of-Wallet Oversized Payload**: Authenticated `alice` writes `sandboxPy` with 25,000 characters (exceeding 10,000 limit) or `done` array with 200 items (exceeding 150 limit).
12. **Orphaned Subcollection Record**: Authenticated `alice` attempts to create `/users/alice/lessonProgress/l1` before `/users/alice` exists, or with `lessonId: "l2"` mismatching the path `l1`.
