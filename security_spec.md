# Security Specification — Member Registry, Form Responses & Admin Moderation

## 1. Data Invariants
1. Every `Member`, `FormResponse`, `AdminNotification`, and `CloudVaultEntry` document must contain strictly validated fields matching `firebase-blueprint.json` with zero shadow/ghost fields.
2. `customUserId` must be strictly uppercase alphanumeric (`^[A-Z0-9]{5,16}$`) with zero symbols or spaces, and must be atomically reserved in `/userIdRegistry/{customUserId}`.
3. `username` and `usernameLower` must be strictly alphanumeric (`^[a-zA-Z0-9]{3,20}$` / `^[a-z0-9]{3,20}$`) with zero symbols or spaces, and must be atomically reserved in `/usernameRegistry/{usernameLower}`.
4. Self-registered users can only create `/members/{request.auth.uid}` with `status == 'pending'`, `reviewedBy == ''`, `createdAt == request.time`, `updatedAt == request.time`, and verified email matching `request.auth.token.email`.
5. Public registration form submissions write `/formResponses/{responseId}` and `/adminNotifications/{notifId}` only in `create` mode with `status == 'pending'`, `isRead == false`, and `submittedAt/createdAt == request.time`. Non-admins can NEVER `get`, `list`, `update`, or `delete` `/formResponses` or `/adminNotifications`.
6. `/cloudVault/{lookupHash}` is keyed by a 64-character lowercase SHA-256 hash (`^[a-f0-9]{64}$`), contains ZERO plaintext PII (only random salt, SHA-256 verifier, and AES-GCM ciphertext), and forbids `list` (`allow list: if false`).
7. Non-admin users can never change `status`, `statusReason`, `reviewedBy`, `uid`, `customUserId`, `username`, `usernameLower`, `email`, or `createdAt`.
8. Once a member is `'banned'`, they are completely locked from editing or deleting their member record or releasing their banned `customUserId` reservation.
9. Only verified Admins (`isAdmin()`, where `qfxppp@gmail.com` with `email_verified == true` is bootstrap admin) can approve, reject, ban, or unban members, view `/formResponses` and `/adminNotifications`, view full PII across members, or write immutable `/auditLogs/{logId}` entries.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Self-Approval Escalation**: Member creates `/members/{uid}` or `/formResponses/{id}` with `status: 'approved'` -> DENIED (`incoming().status == 'pending'`).
2. **Symbol Injection in User ID**: Member submits `customUserId: 'USER@123!'` -> DENIED (`^[A-Z0-9]{5,16}$`).
3. **Symbol Injection in Username**: Member submits `username: 'john_doe$1'` -> DENIED (`^[a-zA-Z0-9]{3,20}$`).
4. **UID Spoofing**: User A creates `/members/{userB_uid}` -> DENIED (`memberId == request.auth.uid`).
5. **Email Spoofing**: User submits `email: 'victim@example.com'` not matching `request.auth.token.email` in `/members` -> DENIED.
6. **Unverified Token Spoof**: Request with `email_verified: false` attempts admin action -> DENIED (`isVerifiedEmail()`).
7. **Shadow / Ghost Field Injection**: Payload adds `isAdmin: true` or `role: 'superadmin'` -> DENIED (`hasOnly(...)`).
8. **Orphaned Registry Bypass**: Creating `/members/{uid}` without atomic batch `userIdRegistry` and `usernameRegistry` docs -> DENIED (`existsAfter(...)`).
9. **Non-Admin Form Response Scraping**: Non-admin executes `getDocs(collection(db, 'formResponses'))` or `getDoc` on `/adminNotifications` -> DENIED (`isAdmin()`).
10. **Pre-Read Notification Tampering**: Creating `/adminNotifications/{id}` with `isRead: true` -> DENIED (`incoming().isRead == false`).
11. **Vault Enumeration Attack**: Calling `getDocs(collection(db, 'cloudVault'))` -> DENIED (`allow list: if false`).
12. **Audit Log Tampering**: Non-admin creates/reads `/auditLogs/{id}` or admin tries to `update`/`delete` an existing audit log -> DENIED.
13. **Unbounded Public List Query**: Listing `/publicPlayers`, `/gameLobbies`, `/communityMoments`, `/liveRooms/*/participants`, `/liveRooms/*/messages`, `/liveRooms/*/signals`, or `/directThreads/*/messages` without an explicit `limit(...)` or exceeding cap -> DENIED (`request.query.limit != null && request.query.limit <= ...`).
14. **Direct Chat / Inbox Enumeration**: Listing `/directThreads` root or `/directInbox` root -> DENIED; only exact SHA-256 thread/inbox subcollections are queryable with schema-validated payloads.

