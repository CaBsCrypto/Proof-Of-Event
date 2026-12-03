# PoW Pass — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Deterministic One-Pass-Per-Attendee-Per-Event**: Every document in `/submissions/{submissionId}` must have `submissionId == eventId + '__' + request.auth.uid`, preventing duplicate submissions or double merch claims per Google account per event.
2. **Parent Event Existence & Open Gate**: A submission cannot be created unless `/events/{eventId}` exists AND its `status == 'active'`.
3. **Zero Self-Approval / Zero Self-Claim**: Attendees can only create submissions with `status == 'pending'`, `adminNote == ''`, `reviewedBy == ''`, `reviewedAt == null`, and `claimedAt == null`. Attendees can only edit their evidence fields while `status in ['pending', 'changes_requested']`, and every resubmit resets `status` to `'pending'`.
4. **Terminal Merch Claim Lock**: Once a submission reaches `status == 'merch_claimed'`, attendees can never modify it; only verified admins can transition `approved -> merch_claimed` (or explicitly revert `merch_claimed -> approved` if an accidental scan occurs).
5. **Verified Identity & PII Isolation**: All writes require `request.auth.token.email_verified == true`. Emails inside `/submissions` and `/admins` are strictly restricted to the owner (`userId == request.auth.uid`) or verified admins (`isAdmin()`).
6. **Strict Timestamp & Schema Bounds**: `createdAt` and `updatedAt` must equal `request.time` on create; `createdAt`, `userId`, `userEmail`, `eventId`, and `passCode` are immutable after create. Every string enforces explicit `.size()` bounds matching `firebase-blueprint.json`.
7. **PII-Free Leaderboard Isolation (`/rankings/{userId}`)**: Ranking entries store zero PII (no emails, no admin notes) and are publicly listable strictly via `resource.data.isPublic == true`. Only verified admins (`isAdmin()`) may create, update, or delete ranking entries; `approvedCount` must be `1..10000`, `claimedCount <= approvedCount`, and `approvedEventIds` is strictly bounded (`1..100` slugs).
8. **Attendee-Owned Professional Profile (`/profiles/{userId}`)**: Only the verified owner (`userId == request.auth.uid`) may create or update their own `/profiles/{userId}` document. Only the owner or verified admins (`isAdmin()`) may read it (`list` is strictly `isAdmin()`). `githubUsername` (0..39) and `portfolioUrl` (0..300) are regex-validated to block `javascript:` URLs or malformed handles; `userId` and `createdAt` are immutable.

## 2. The "Dirty Dozen" (+ Ranking & Profile) Adversarial Payloads

1. **Identity Spoofing (Create)**: Attendee A attempts to create a submission with `userId: "victim_uid"`.
2. **Self-Approval Escalation (Create)**: Attendee creates a submission with `status: "approved"` or `status: "merch_claimed"`.
3. **Shadow Field Injection (Create/Update)**: Attendee sends valid fields plus ghost field `isVip: true` or `role: "admin"`.
4. **Orphaned / Closed Event Write (Create)**: Attendee submits proof of work targeting a non-existent or `closed` event.
5. **Email Spoofing (Unverified Admin Claim)**: Unauthenticated or unverified token (`email_verified: false`) with bootstrap email tries to create an event.
6. **Admin Roster Escalation**: Non-admin authenticated user attempts to write their own email into `/admins/{adminId}`.
7. **PII Scraping (Submissions Get/List)**: Attendee A attempts to read Attendee B's submission document containing `userEmail`.
8. **State Shortcutting (Attendee Update)**: Attendee tries to update their own `pending` submission directly to `status: "approved"`.
9. **Terminal State Tampering**: Attendee attempts to modify `githubUrl` or `deployUrl` after their submission is `approved` or `merch_claimed`.
10. **Immutable Field Mutation**: Attendee attempts to alter `passCode`, `eventId`, `userEmail`, or `createdAt` during a resubmit update.
11. **Value & ID Poisoning**: Attacker sends a 5KB string in `githubUrl`, an invalid non-GitHub URL, or a 500-char invalid `eventId` containing spaces/slashes.
12. **Client Timestamp Forgery**: Client attempts to backdate `createdAt` or `updatedAt` instead of using `serverTimestamp()` (`request.time`).
13. **Ranking Self-Inflation**: Attendee attempts to create or update `/rankings/{ownUid}` with `approvedCount: 999`.
14. **Ranking PII / Ghost Field Injection**: Admin or client attempts to write `userEmail` inside `/rankings/{userId}`.
15. **Ranking Array / Count Invariant Violation**: Write to `/rankings/{userId}` with `claimedCount > approvedCount` or `approvedEventIds` exceeding 100 items or empty.
16. **Cross-User Profile Tampering**: Attendee A attempts to write or read `/profiles/victim_uid`.
17. **Profile XSS / Invalid URL Injection**: Attendee attempts to save `portfolioUrl: "javascript:alert(1)"` or an invalid `githubUsername` containing spaces/slashes.
18. **Profile Ghost Field Escalation**: Attendee attempts to inject `isAdmin: true` or `role: "organizer"` inside `/profiles/{ownUid}`.
