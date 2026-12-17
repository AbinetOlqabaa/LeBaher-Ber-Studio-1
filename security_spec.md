# Security Specification — Firestore Rules TDD

## 1. Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`) and are strictly readable and writable only by the verified owner (`request.auth.uid == userId`). Blanket `list` on `/users` is forbidden.
2. Every project (`/projects/{projectId}`) belongs to an immutable `ownerId` equal to `request.auth.uid`.
3. Every sub-resource (`/chapters/{chapterId}`, `/characters/{characterId}`, `/pronunciations/{entryId}`, `/checkpoints/{checkpointId}`) must carry `projectId` matching the parent path and `ownerId` matching `request.auth.uid` AND verified via the parent project's `get()` Master Gate.
4. All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. All string fields enforce explicit `.size()` bounds; all timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
6. Once a checkpoint reaches terminal `status == 'ARCHIVED'`, client updates are blocked.

## 2. The "Dirty Dozen" Attack Payloads (Must All Yield PERMISSION_DENIED)
1. **Unauthenticated read/write**: Read `/projects/lebaher_ber` with `auth == null`.
2. **Unverified email write**: Create `/projects/lebaher_ber` with `auth.token.email_verified == false`.
3. **User PII enumeration**: `list` query on `/users`.
4. **Cross-user project read**: Read `/projects/p1` owned by `alice` as `bob`.
5. **Identity spoofing on create**: Create `/projects/p2` with `ownerId: "alice"` while authenticated as `bob`.
6. **Shadow/Ghost field injection**: Create `/projects/p2` adding `{ "isAdmin": true }`.
7. **ID poisoning (1.5KB path ID)**: Write `/projects/${'a'.repeat(1500)}`.
8. **Immutable field mutation**: Update `/projects/p1` changing `ownerId` or `createdAt`.
9. **Timestamp forgery**: Create `/projects/p1` with `createdAt` != `request.time`.
10. **Orphaned subcollection write**: Create `/projects/nonexistent/chapters/ch5` when parent `/projects/nonexistent` does not exist.
11. **Value poisoning on update**: Update `/projects/p1/chapters/ch5` with invalid status `"HACKED"` or oversized `title` (`> 200` chars).
12. **Terminal state tampering**: Update `/projects/p1/checkpoints/cp1` after `status == 'ARCHIVED'`.
