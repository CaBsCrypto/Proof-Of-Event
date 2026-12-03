/**
 * Security Rules Verification Spec for PoW Pass ("Dirty Dozen" Payloads).
 * Run with Firebase Emulator Suite & @firebase/rules-unit-testing if executing locally.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: 'admins' | 'events' | 'submissions' | 'rankings' | 'profiles';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
  };
  docId: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Submission Create',
    collection: 'submissions',
    operation: 'create',
    actor: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    docId: 'hack-2026__victim_uid',
    payload: {
      eventId: 'hack-2026',
      userId: 'victim_uid',
      userEmail: 'attacker@example.com',
      status: 'pending',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'submissionId == eventId + "__" + request.auth.uid && incoming().userId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Approval on Submission Create',
    collection: 'submissions',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      eventId: 'hack-2026',
      userId: 'builder_1',
      status: 'approved',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().status == "pending"',
  },
  {
    id: 3,
    name: 'Shadow Ghost Field Injection',
    collection: 'submissions',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      eventId: 'hack-2026',
      userId: 'builder_1',
      status: 'pending',
      isVerified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidSubmission() keys().hasOnly(...) strict whitelist',
  },
  {
    id: 4,
    name: 'Orphaned or Closed Event Submission',
    collection: 'submissions',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'closed-event__builder_1',
    payload: {
      eventId: 'closed-event',
      userId: 'builder_1',
      status: 'pending',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'exists(/events/$(eventId)) && get(/events/$(eventId)).data.status == "active"',
  },
  {
    id: 5,
    name: 'Email Spoofing with Unverified Token',
    collection: 'events',
    operation: 'create',
    actor: { uid: 'spoof_uid', email: 'cabscryptocontacto@gmail.com', email_verified: false },
    docId: 'fake-event',
    payload: {
      slug: 'fake-event',
      title: 'Fake Event',
      status: 'active',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'Non-Admin Self-Promotion in /admins',
    collection: 'admins',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'builder1_example_com',
    payload: {
      email: 'builder1@example.com',
      displayName: 'Rogue',
      addedBy: 'builder_1',
      addedByEmail: 'builder1@example.com',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow create: if ... && isAdmin()',
  },
  {
    id: 7,
    name: 'Cross-Attendee PII Read on /submissions',
    collection: 'submissions',
    operation: 'get',
    actor: { uid: 'builder_2', email: 'builder2@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().userId == request.auth.uid || isAdmin()',
  },
  {
    id: 8,
    name: 'Attendee State Shortcutting to Approved',
    collection: 'submissions',
    operation: 'update',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      status: 'approved',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'Attendee update branch enforces incoming().status == "pending"',
  },
  {
    id: 9,
    name: 'Attendee Edit After Merch Approved/Claimed',
    collection: 'submissions',
    operation: 'update',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      githubUrl: 'https://github.com/evil/repo',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().status in ["pending", "changes_requested"]',
  },
  {
    id: 10,
    name: 'Immutable PassCode Mutation',
    collection: 'submissions',
    operation: 'update',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      passCode: 'POW-FFFF',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().passCode == existing().passCode && affectedKeys().hasOnly(...)',
  },
  {
    id: 11,
    name: 'Value & ID Poisoning (Oversized Payload / Invalid URL)',
    collection: 'submissions',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'hack-2026__builder_1',
    payload: {
      githubUrl: 'https://not-github.com/' + 'a'.repeat(500),
      deployUrl: 'javascript:alert(1)',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidSubmission() regex & size bounds',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    collection: 'events',
    operation: 'create',
    actor: { uid: 'admin_uid', email: 'cabscryptocontacto@gmail.com', email_verified: true },
    docId: 'valid-event',
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 13,
    name: 'Attendee Self-Inflation on /rankings',
    collection: 'rankings',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      userId: 'builder_1',
      userName: 'Builder One',
      approvedCount: 99,
      claimedCount: 99,
      isPublic: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow create: if ... && isAdmin()',
  },
  {
    id: 14,
    name: 'PII Ghost Field Injection on /rankings',
    collection: 'rankings',
    operation: 'create',
    actor: { uid: 'admin_uid', email: 'cabscryptocontacto@gmail.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      userId: 'builder_1',
      userName: 'Builder One',
      userEmail: 'leak@example.com',
      approvedCount: 1,
      claimedCount: 0,
      isPublic: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidRanking() keys().hasOnly(...) rejects PII fields',
  },
  {
    id: 15,
    name: 'Ranking Count & Array Bounds Violation',
    collection: 'rankings',
    operation: 'update',
    actor: { uid: 'admin_uid', email: 'cabscryptocontacto@gmail.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      approvedCount: 1,
      claimedCount: 5,
      approvedEventIds: [],
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidRanking() enforces claimedCount <= approvedCount && approvedEventIds.size() >= 1',
  },
  {
    id: 16,
    name: 'Cross-User Profile Tampering',
    collection: 'profiles',
    operation: 'update',
    actor: { uid: 'builder_2', email: 'builder2@example.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      githubUsername: 'hijacked',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().userId == request.auth.uid && userId == request.auth.uid',
  },
  {
    id: 17,
    name: 'Profile XSS Portfolio URL Injection',
    collection: 'profiles',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      userId: 'builder_1',
      displayName: 'Builder One',
      headline: 'Dev',
      githubUsername: 'bad handle/../../',
      portfolioUrl: 'javascript:alert(1)',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidProfile() enforces strict GitHub handle and https:// portfolio regexes',
  },
  {
    id: 18,
    name: 'Profile Ghost Role Field Escalation',
    collection: 'profiles',
    operation: 'create',
    actor: { uid: 'builder_1', email: 'builder1@example.com', email_verified: true },
    docId: 'builder_1',
    payload: {
      userId: 'builder_1',
      displayName: 'Builder One',
      headline: 'Dev',
      githubUsername: 'builderone',
      portfolioUrl: 'https://builder.dev',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidProfile() keys().hasOnly(...) rejects unapproved fields',
  },
];
