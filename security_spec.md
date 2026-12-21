# StudyFlow V2 — Security Specification

## 1. Data Invariants
- All user data lives strictly under `/users/{userId}` and its subcollections.
- Only the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read, list, create, update, or delete records under their subtree.
- Every document enforces `ownerId == userId == request.auth.uid` (immutable on update).
- Every string field enforces an explicit maximum length matching `firebase-blueprint.json`.
- Every document ID matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
- `createdAt` equals `request.time` on create and is immutable on update.
- `updatedAt` equals `request.time` on both create and update.
- Unknown/shadow keys are rejected via `keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/tasks/t1`.
2. Authenticated user `u2` attempting `get` or `list` on `/users/u1/semesters`.
3. Unverified email (`email_verified: false`) writing `/users/u1/tasks/t1`.
4. Identity spoofing: `u1` creating `/users/u1/tasks/t1` with `ownerId: "u2"`.
5. Shadow field injection: adding `isAdmin: true` on `/users/u1`.
6. Timestamp tampering: setting `createdAt` to a client-supplied past timestamp instead of `request.time`.
7. Modifying immutable `ownerId` or `createdAt` during an update.
8. Resource poisoning: creating a course or task with a 2KB document ID or invalid characters (`../bad`).
9. Value poisoning: setting `weight: 999` or `title` exceeding `maxLength` on an assessment.
10. Cross-owner list scraping: `u2` running `list` on `/users/u1/notes`.
11. Deleting another user's semester at `/users/u1/semesters/s1`.
12. Accessing an undeclared path such as `/admin/config`.
