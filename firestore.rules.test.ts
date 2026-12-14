/**
 * Security Rules Adversarial Verification Suite ("Dirty Dozen" Specification)
 * Used to document and assert all 12 security invariants against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payloadOrQuery: Record<string, unknown>;
}

export const DIRTY_DOZEN_TEST_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on User Create',
    collection: '/users/{uid}',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      uid: 'attacker_uid',
      role: 'admin',
      roleLabel: 'Administrator',
      active: true,
    },
  },
  {
    id: 2,
    name: 'Role Tampering on User Update',
    collection: '/users/{uid}',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      role: 'kepala_dinas',
    },
  },
  {
    id: 3,
    name: 'Ghost Field Injection on Request Create',
    collection: '/requests/{requestId}',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      status: 'Diajukan',
      ghostBypass: true,
    },
  },
  {
    id: 4,
    name: 'Identity Spoofing on Request Create',
    collection: '/requests/{requestId}',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      ownerUid: 'someone_elses_uid',
      status: 'Diajukan',
    },
  },
  {
    id: 5,
    name: 'Cross-Bidang List Scraping',
    collection: '/requests',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      actorRole: 'pemohon',
      actorBidang: 'Sekretariat',
      unscopedQuery: true,
    },
  },
  {
    id: 6,
    name: 'Stage Shortcutting to Issued Permit',
    collection: '/requests/{requestId}',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      actorRole: 'pemohon',
      status: 'Surat Izin Terbit (Siap Serah Terima)',
    },
  },
  {
    id: 7,
    name: 'Paraf Order Bypass by Sekretaris',
    collection: '/requests/{requestId}',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      actorRole: 'sekretaris',
      skipParaf1And2: true,
    },
  },
  {
    id: 8,
    name: 'Terminal State Mutation by Non-Admin',
    collection: '/requests/{requestId}',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      existingStatus: 'Selesai / Dikembalikan',
      status: 'Sedang Dipinjam',
    },
  },
  {
    id: 9,
    name: 'Audit Log Immutability Violation',
    collection: '/requests/{requestId}/activityLogs/{logId}',
    operation: 'delete',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      logId: 'log_001',
    },
  },
  {
    id: 10,
    name: 'PII User Directory Enumeration',
    collection: '/users',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      actorRole: 'pemohon',
    },
  },
  {
    id: 11,
    name: 'Backdated Timestamp Spoofing',
    collection: '/requests/{requestId}',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      createdAt: '2020-01-01T00:00:00.000Z',
    },
  },
  {
    id: 12,
    name: 'ID Poisoning & Oversized Payload',
    collection: '/requests/{requestId}',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payloadOrQuery: {
      requestId: '../bad$$$id',
      namaLength: 500000,
    },
  },
];
