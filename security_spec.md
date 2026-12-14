# SIPAS DISPERSIP — Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Privilege Isolation**:
   - Administrator privileges (`isAdmin()`) strictly require verified Google Sign-In (`request.auth.token.email_verified == true` and `haikalgoodiebag@gmail.com` or `/admins/{uid}`).
   - Operational accounts authenticate via Firebase Email/Password using institutional `@sipas.dispersip.id` credentials. When creating `/users/{uid}`, non-admins MUST match their exact institutional email (`request.auth.token.email`) and its fixed official role; arbitrary emails cannot create profiles or self-assign `admin` or structural roles.
   - Updating `/users/{uid}` by its owner can ONLY modify `nama`, `nip`, `jabatan`, `bidang`, `updatedAt`; `role`, `roleLabel`, `active`, `uid`, `email`, and `createdAt` are immutable to non-admins.
2. **RBAC & Bidang Scoping on `/requests/{requestId}`**:
   - `pemohon` users can ONLY create requests with `ownerUid == request.auth.uid` and `status == 'Diajukan'`.
   - `pemohon` users can ONLY read or list requests where `ownerUid == request.auth.uid` or `ownerBidang == currentUserBidang()`.
   - Structural officials (`pengurus_barang`, `kasubbag_umpeg`, `sekretaris`, `kepala_dinas`) and `admin` can read/list requests to execute workflow stages.
   - Deleting a request is strictly limited to `pengurus_barang`, `kasubbag_umpeg`, or `admin`.
3. **Workflow State Machine & Terminal Locking**:
   - State transitions follow exact stages: `Diajukan` / `Dikembalikan untuk Dilengkapi` -> Formulir 2A (`pengurus_barang`) -> `Terverifikasi (Menunggu Persetujuan Kasubbag)` -> Formulir 2B (`kasubbag_umpeg`) -> `Disetujui (Proses Paraf & Pengesahan Surat Izin)` -> 3 sequential parafs (`pengurus_barang` -> `kasubbag_umpeg` -> `sekretaris`) -> Pengesahan (`kepala_dinas`) -> `Surat Izin Terbit (Siap Serah Terima)` -> Formulir 4A (`pengurus_barang`) -> `Sedang Dipinjam` -> optional `Menunggu Konfirmasi Pengembalian` (`pemohon`) -> Formulir 4B (`pengurus_barang`) -> `Selesai / Dikembalikan`.
   - Terminal statuses (`Ditolak`, `Tidak Dapat Diproses`, `Selesai / Dikembalikan`) are locked against non-admin updates.
4. **Immutable Audit Trail & TTE Registry**:
   - `/requests/{requestId}/activityLogs/{logId}` is append-only (`allow update, delete: if false`), requires `exists(/requests/$(requestId))`, `actorUid == request.auth.uid`, and `timestamp == request.time`.
   - `/tte_registry/{kodeVerifikasi}` and `/tte_hashes/{hashSha256}` can ONLY be created by `kepala_dinas` or `admin`, cannot be updated (`allow update: if false`), and contain NO personal phone numbers or emails.
5. **PII Isolation & Zero Query Scraping**:
   - `/users/{userId}` can ONLY be read by the owner or `admin`.
   - `/public_summary/portal` and `/tte_registry/{kodeVerifikasi}` expose only institutional metrics, unit names, asset names, and official signature metadata; `allow list` is disabled (`false`) on `/public_summary` and restricted to `admin` on `/tte_registry` and `/tte_hashes`.
6. **Temporal Integrity & Path/Size Bounds**:
   - Every `createdAt`, `updatedAt`, and `timestamp` must equal `request.time`.
   - Every document ID variable is validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
   - Every string field has explicit `.size()` upper bounds to block Denial-of-Wallet payloads.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation on User Create**: Non-admin user tries `setDoc(doc(db, 'users', uid), { ..., role: 'admin', active: true })` -> MUST return `PERMISSION_DENIED`.
2. **Role Tampering on User Update (Shadow Update)**: Pemohon tries `updateDoc(doc(db, 'users', uid), { role: 'kepala_dinas', updatedAt: serverTimestamp() })` -> MUST return `PERMISSION_DENIED`.
3. **Ghost Field Injection on Request Create**: Pemohon sends `setDoc(doc(db, 'requests', 'req_x'), { ...validRequest, isApproved: true })` -> MUST return `PERMISSION_DENIED`.
4. **Identity Spoofing on Request Create**: Pemohon sends `{ ...validRequest, ownerUid: 'other_uid' }` -> MUST return `PERMISSION_DENIED`.
5. **Cross-Bidang List Scraping**: Pemohon from `Sekretariat` queries `collection(db, 'requests')` without `where('ownerBidang', '==', 'Sekretariat')` -> MUST return `PERMISSION_DENIED`.
6. **Stage Shortcutting (Direct TTE Approval)**: Pemohon or Pengurus Barang attempts to update `status: 'Surat Izin Terbit (Siap Serah Terima)'` and inject `formulir3` on a `Diajukan` request -> MUST return `PERMISSION_DENIED`.
7. **Paraf Order Bypass**: Sekretaris tries to add `parafSekretaris` before `parafPengurusBarang` and `parafKasubbagUmpeg` exist -> MUST return `PERMISSION_DENIED`.
8. **Terminal State Mutation**: Pengurus Barang tries to reopen a `Selesai / Dikembalikan` or `Ditolak` request -> MUST return `PERMISSION_DENIED`.
9. **Audit Log Tampering**: User tries `updateDoc` or `deleteDoc` on `/requests/{id}/activityLogs/{logId}` -> MUST return `PERMISSION_DENIED`.
10. **PII User Directory Enumeration**: Non-admin user tries `getDocs(collection(db, 'users'))` or `getDoc(doc(db, 'users', 'other_uid'))` -> MUST return `PERMISSION_DENIED`.
11. **Backdated Timestamp Spoofing**: User submits `createdAt: Timestamp.fromDate(new Date('2020-01-01'))` instead of `serverTimestamp()` -> MUST return `PERMISSION_DENIED`.
12. **ID Poisoning / Oversized Payload**: User tries to create `/requests/invalid..id$$$` or injects a 500 KB string into `formulir1.identitas.nama` -> MUST return `PERMISSION_DENIED`.
