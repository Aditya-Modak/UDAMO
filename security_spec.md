# UDAMO Firestore Security Specification

## 1. Data Invariants
- Every user's data is strictly isolated under `/users/{userId}/...`.
- A user may only read, create, update, or delete documents where `request.auth.uid == userId` AND `ownerId == request.auth.uid`.
- PII (`email`) is isolated in `/users/{userId}/private/info` and readable only by the verified owner.
- Every write requires `request.auth != null && request.auth.token.email_verified == true`.
- `ownerId` and `createdAt` are immutable after document creation.
- All timestamps (`createdAt` on create, `updatedAt` on create/update) must equal `request.time`.
- All document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- No shadow/unexpected fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read of `/users/alice`** -> DENIED.
2. **Cross-user read of `/users/alice/private/info` as Bob** -> DENIED.
3. **Cross-user list of `/users/alice/sessions` as Bob** -> DENIED.
4. **Spoofed `ownerId`** (Alice creating `/users/alice/sessions/s1` with `ownerId: "bob"`) -> DENIED.
5. **Unverified email write** (`email_verified: false`) -> DENIED.
6. **Shadow/ghost field on create** (`isAdmin: true` on `/users/alice`) -> DENIED.
7. **ID poisoning** (creating session with 200-char ID or invalid characters `$%^`) -> DENIED.
8. **Mutating `ownerId` or `createdAt` on update** -> DENIED.
9. **Client-forged timestamp** (`createdAt` != `request.time`) -> DENIED.
10. **Oversized string** (`title` > 200 chars or `response` > 40000 chars) -> DENIED.
11. **Unbounded array** (`messages` list > 100 items or `nodes` list > 24 items) -> DENIED.
12. **Invalid enum value** (`theme: "purple"` or `difficulty: "impossible"`) -> DENIED.
