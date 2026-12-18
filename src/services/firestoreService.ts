import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  buildInstitutionalEmail,
  LEGACY_BIDANG_MAP,
  normalizeAssetBorrowScope,
  normalizeLegacyBidang,
  normalizeLegacyJabatan,
  OFFICIAL_ROLE_DIRECTORY,
  ROLE_LABELS,
} from '../constants/officialData';
import { auth, db, getSecondaryAuth, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActivityLogEntry,
  AppNotification,
  AssetBorrowScope,
  AssetExcelColumnMapping,
  AssetExcelSchemaConfig,
  AssetItem,
  AuthUser,
  ExternalApplicantInfo,
  Formulir1Data,
  Formulir2AData,
  Formulir2BData,
  Formulir3Data,
  Formulir4AData,
  Formulir4BData,
  LoanRequest,
  PublicPortalSummary,
  PublicServiceReminder,
  PublicUserOption,
  RequestStatus,
  TteVerificationResult,
  UserRole,
} from '../types';
import {
  buildPublicSummaryPayload,
  checkScheduleConflictFromLists,
  computeCanonicalTteHash,
  enrichWithSla,
  toRomanMonth,
} from '../utils/slaAndTte';
import { DEFAULT_SAMPLE_ASSETS, seedSampleAssetsOnly } from './seedData';

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeCustomFields(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of entries) {
    const key = k.trim().slice(0, 90);
    if (!key) continue;
    const strVal = v === null || v === undefined ? '' : String(v).trim().slice(0, 300);
    if (!strVal) continue;
    out[key] = strVal;
    count++;
    if (count >= 30) break;
  }
  return count > 0 ? out : undefined;
}

function mapUserDocToAuthUser(id: string, data: Record<string, unknown>): AuthUser {
  const role = (data.role as UserRole) || 'pemohon';
  return {
    id,
    username: String(data.username || id),
    email: typeof data.email === 'string' ? data.email : undefined,
    nama: String(data.nama || 'Pengguna SIPAS'),
    nip: String(data.nip || '-'),
    jabatan: String(data.jabatan || ROLE_LABELS[role] || 'Pegawai'),
    bidang: String(data.bidang || 'Sekretariat'),
    role,
    trueRole: role,
    roleLabel: String(data.roleLabel || ROLE_LABELS[role] || 'Pemohon Bidang'),
    active: data.active !== false,
  };
}

function mapRequestDoc(id: string, data: Record<string, unknown>, logs: ActivityLogEntry[] = []): LoanRequest {
  const raw: LoanRequest = {
    id,
    nomorPermohonan: String(data.nomorPermohonan || id),
    ownerUserId: String(data.ownerUid || ''),
    ownerBidang: String(data.ownerBidang || ''),
    status: data.status as RequestStatus,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    ...(typeof data.handoverAt === 'string' && data.handoverAt ? { handoverAt: data.handoverAt } : {}),
    ...(typeof data.returnedAt === 'string' && data.returnedAt ? { returnedAt: data.returnedAt } : {}),
    ...(typeof data.pemohonMarkedReturn === 'boolean' ? { pemohonMarkedReturn: data.pemohonMarkedReturn } : {}),
    ...(typeof data.pemohonMarkedReturnAt === 'string' && data.pemohonMarkedReturnAt
      ? { pemohonMarkedReturnAt: data.pemohonMarkedReturnAt }
      : {}),
    formulir1: data.formulir1 as Formulir1Data,
    ...(data.formulir2A ? { formulir2A: data.formulir2A as Formulir2AData } : {}),
    ...(data.formulir2B ? { formulir2B: data.formulir2B as Formulir2BData } : {}),
    ...(data.formulir3 ? { formulir3: data.formulir3 as Formulir3Data } : {}),
    ...(data.formulir4A ? { formulir4A: data.formulir4A as Formulir4AData } : {}),
    ...(data.formulir4B ? { formulir4B: data.formulir4B as Formulir4BData } : {}),
    activityLog: logs,
  };
  return enrichWithSla(raw);
}

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

function resolveAuthPreset(identifier: string, availableAccounts: PublicUserOption[] = []) {
  const trimmed = identifier.trim();
  const normalized = trimmed.toLowerCase();
  if (!trimmed) return null;

  const customMatch =
    availableAccounts.find((a) => a.id === trimmed) ||
    availableAccounts.find((a) => a.username.toLowerCase() === normalized) ||
    availableAccounts.find((a) => (a.email || '').toLowerCase() === normalized);

  const presetMatch =
    (customMatch ? OFFICIAL_ROLE_DIRECTORY.find((p) => p.id === customMatch.id) : undefined) ||
    OFFICIAL_ROLE_DIRECTORY.find((a) => a.id === trimmed) ||
    OFFICIAL_ROLE_DIRECTORY.find((a) => a.username.toLowerCase() === normalized) ||
    OFFICIAL_ROLE_DIRECTORY.find((a) => (a.email || buildInstitutionalEmail(a.username)).toLowerCase() === normalized);

  if (customMatch && presetMatch) {
    return {
      ...presetMatch,
      ...customMatch,
      email: presetMatch.email || buildInstitutionalEmail(presetMatch.username),
      demoPasswordHint: presetMatch.demoPasswordHint,
    };
  }
  return presetMatch || customMatch || null;
}

export async function signInWithOperationalPassword(
  accountIdentifier: string,
  password: string,
  availableAccounts: PublicUserOption[] = []
): Promise<FirebaseUser> {
  const trimmedId = accountIdentifier.trim();
  if (!trimmedId) {
    throw new Error('Masukkan username atau email terlebih dahulu.');
  }

  const preset = resolveAuthPreset(trimmedId, availableAccounts);
  if (preset?.role === 'admin' || trimmedId.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Akun Administrator masuk secara eksklusif menggunakan tombol Masuk dengan Akun Google.');
  }

  const isDirectEmail = trimmedId.includes('@');
  if (!preset && !isDirectEmail) {
    throw new Error(
      `Identitas login "${trimmedId}" tidak dikenali. Periksa kembali username atau email Anda.`
    );
  }
  if (!password) {
    throw new Error('Masukkan kata sandi terlebih dahulu.');
  }

  const email = preset
    ? preset.email || buildInstitutionalEmail(preset.username)
    : trimmedId.toLowerCase();
  const displayLabel = preset ? `${preset.roleLabel} (${preset.username})` : trimmedId;

  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isProviderDisabled =
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      rawMsg.includes('PASSWORD_LOGIN_DISABLED') ||
      rawMsg.includes('OPERATION_NOT_ALLOWED');

    if (isProviderDisabled) {
      throw new Error(
        'EMAIL_PASSWORD_DISABLED: Penyedia login Email/Password belum diaktifkan pada Firebase Console proyek gen-lang-client-0831384960 (PASSWORD_LOGIN_DISABLED). Aktifkan Email/Password di menu Authentication > Sign-in method.'
      );
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Terlalu banyak percobaan masuk yang gagal. Silakan tunggu beberapa saat sebelum mencoba lagi.');
    }
    if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
      if (preset?.demoPasswordHint && password === preset.demoPasswordHint) {
        try {
          const created = await createUserWithEmailAndPassword(auth, email, password);
          return created.user;
        } catch (createErr) {
          const createCode = (createErr as { code?: string })?.code || '';
          const createMsg = createErr instanceof Error ? createErr.message : String(createErr);
          if (
            createCode === 'auth/operation-not-allowed' ||
            createCode === 'auth/admin-restricted-operation' ||
            createMsg.includes('PASSWORD_LOGIN_DISABLED') ||
            createMsg.includes('OPERATION_NOT_ALLOWED')
          ) {
            throw new Error(
              'EMAIL_PASSWORD_DISABLED: Penyedia login Email/Password belum diaktifkan pada Firebase Console proyek gen-lang-client-0831384960 (PASSWORD_LOGIN_DISABLED). Aktifkan Email/Password di menu Authentication > Sign-in method.'
            );
          }
          if (createCode === 'auth/email-already-in-use') {
            throw new Error(`Kata sandi salah untuk akun ${displayLabel}.`);
          }
          throw createErr;
        }
      }
      throw new Error(`Kata sandi salah untuk akun ${displayLabel}.`);
    }
    throw err;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(
  fbUser: FirebaseUser
): Promise<{ user: AuthUser | null; rejectedReason?: string }> {
  const userPath = `users/${fbUser.uid}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', fbUser.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const email = (fbUser.email || '').toLowerCase();
  const isBootstrapAdmin = email === BOOTSTRAP_ADMIN_EMAIL && fbUser.emailVerified;
  const isGoogleProvider = fbUser.providerData.some((p) => p.providerId === 'google.com');

  if (snap.exists()) {
    let profile = mapUserDocToAuthUser(snap.id, snap.data() as Record<string, unknown>);
    const normalizedBidang = normalizeLegacyBidang(profile.bidang);
    const normalizedNama = normalizeLegacyBidang(profile.nama);
    const normalizedJabatan = normalizeLegacyJabatan(profile.jabatan);

    if (
      normalizedBidang !== profile.bidang ||
      normalizedNama !== profile.nama ||
      normalizedJabatan !== profile.jabatan
    ) {
      profile = {
        ...profile,
        bidang: normalizedBidang,
        nama: normalizedNama,
        jabatan: normalizedJabatan,
      };
      if (profile.active) {
        try {
          await updateDoc(doc(db, 'users', fbUser.uid), {
            nama: normalizedNama,
            jabatan: normalizedJabatan,
            bidang: normalizedBidang,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Pembaruan nama bidang pada profil pengguna dilewati:', err);
        }
      }
    }

    if (isGoogleProvider && profile.role !== 'admin' && profile.role !== 'pemohon_eksternal' && !isBootstrapAdmin) {
      return {
        user: null,
        rejectedReason:
          'Akun internal instansi masuk menggunakan pilihan unit bidang/pejabat beserta kata sandi. Masuk dengan Akun Google khusus untuk Pemohon Luar Instansi atau Administrator Sistem.',
      };
    }
    if (isBootstrapAdmin && profile.role === 'admin') {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
        if (!adminSnap.exists()) {
          await setDoc(doc(db, 'admins', fbUser.uid), {
            uid: fbUser.uid,
            email: fbUser.email || BOOTSTRAP_ADMIN_EMAIL,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${fbUser.uid}`);
      }
    }
    return { user: profile };
  }

  if (isBootstrapAdmin) {
    const adminPreset = OFFICIAL_ROLE_DIRECTORY.find((a) => a.role === 'admin')!;
    const newAdminProfile = {
      uid: fbUser.uid,
      username: adminPreset.username,
      email: cleanText(fbUser.email || BOOTSTRAP_ADMIN_EMAIL, 180),
      nama: cleanText(fbUser.displayName || adminPreset.nama, 150),
      nip: adminPreset.nip,
      jabatan: adminPreset.jabatan,
      bidang: adminPreset.bidang,
      role: 'admin' as UserRole,
      roleLabel: adminPreset.roleLabel,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', fbUser.uid), newAdminProfile);
      batch.set(doc(db, 'admins', fbUser.uid), {
        uid: fbUser.uid,
        email: newAdminProfile.email,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }

    return {
      user: {
        id: fbUser.uid,
        username: newAdminProfile.username,
        email: newAdminProfile.email,
        nama: newAdminProfile.nama,
        nip: newAdminProfile.nip,
        jabatan: newAdminProfile.jabatan,
        bidang: newAdminProfile.bidang,
        role: 'admin',
        trueRole: 'admin',
        roleLabel: newAdminProfile.roleLabel,
        active: true,
      },
    };
  }

  const institutionalPreset = OFFICIAL_ROLE_DIRECTORY.find(
    (p) => p.role !== 'admin' && (p.email || buildInstitutionalEmail(p.username)).toLowerCase() === email
  );

  if (!institutionalPreset) {
    if (!isGoogleProvider || !fbUser.emailVerified) {
      return {
        user: null,
        rejectedReason:
          'Masuk sebagai Pemohon Luar Instansi wajib menggunakan Akun Google terverifikasi, sedangkan akun internal menggunakan pilihan unit bidang/pejabat dan kata sandi.',
      };
    }

    const rawUsername = cleanText((fbUser.email || fbUser.uid).split('@')[0], 80).replace(/[^a-zA-Z0-9._-]/g, '');
    const rawDisplay = cleanText(fbUser.displayName || rawUsername || 'Pemohon Luar Instansi', 150);
    const safeUsername = rawUsername.length >= 2 ? rawUsername : 'pemohon_luar';
    const safeNama = rawDisplay.length >= 2 ? rawDisplay : 'Pemohon Luar Instansi';

    const externalProfile = {
      uid: fbUser.uid,
      username: safeUsername,
      email: cleanText(fbUser.email || '', 180),
      nama: safeNama,
      nip: '-',
      jabatan: 'Perwakilan Lembaga / Masyarakat',
      bidang: 'Pemohon Luar Instansi / Umum',
      role: 'pemohon_eksternal' as UserRole,
      roleLabel: 'Pemohon Luar Instansi',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'users', fbUser.uid), externalProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }

    return {
      user: {
        id: fbUser.uid,
        username: externalProfile.username,
        email: externalProfile.email,
        nama: externalProfile.nama,
        nip: externalProfile.nip,
        jabatan: externalProfile.jabatan,
        bidang: externalProfile.bidang,
        role: 'pemohon_eksternal',
        trueRole: 'pemohon_eksternal',
        roleLabel: externalProfile.roleLabel,
        active: true,
      },
    };
  }

  const newProfile = {
    uid: fbUser.uid,
    username: institutionalPreset.username,
    email: cleanText(fbUser.email || institutionalPreset.email || '', 180),
    nama: cleanText(institutionalPreset.nama, 150),
    nip: institutionalPreset.nip,
    jabatan: institutionalPreset.jabatan,
    bidang: institutionalPreset.bidang,
    role: institutionalPreset.role as UserRole,
    roleLabel: institutionalPreset.roleLabel,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', fbUser.uid), newProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath);
  }

  return {
    user: {
      id: fbUser.uid,
      username: newProfile.username,
      email: newProfile.email,
      nama: newProfile.nama,
      nip: newProfile.nip,
      jabatan: newProfile.jabatan,
      bidang: newProfile.bidang,
      role: newProfile.role,
      trueRole: newProfile.role,
      roleLabel: newProfile.roleLabel,
      active: true,
    },
  };
}

export async function updateOwnBidang(uid: string, bidang: string): Promise<void> {
  const cleanBidang = cleanText(bidang, 200);
  if (!cleanBidang) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      bidang: cleanBidang,
      jabatan: `Admin ${cleanBidang}`,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

function mergePublicAccountsDirectory(rawAkunPublik: unknown): PublicUserOption[] {
  if (!Array.isArray(rawAkunPublik) || rawAkunPublik.length === 0) {
    return OFFICIAL_ROLE_DIRECTORY;
  }

  const publicEntries = rawAkunPublik.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));

  return OFFICIAL_ROLE_DIRECTORY.map((preset) => {
    const match = publicEntries.find((entry) => String(entry.id || '') === preset.id);
    if (!match) return preset;
    const role = (typeof match.role === 'string' && match.role in ROLE_LABELS ? match.role : preset.role) as UserRole;
    const rawNama = cleanText(match.nama, 150);
    const rawJabatan = typeof match.jabatan === 'string' ? cleanText(match.jabatan, 150) : '';
    const rawBidang = cleanText(match.bidang, 200);
    return {
      ...preset,
      username: cleanText(match.username, 80) || preset.username,
      nama: rawNama ? normalizeLegacyBidang(rawNama) : preset.nama,
      nip: typeof match.nip === 'string' ? cleanText(match.nip, 50) : preset.nip,
      jabatan: rawJabatan ? normalizeLegacyJabatan(rawJabatan) : preset.jabatan,
      bidang: rawBidang ? normalizeLegacyBidang(rawBidang) : preset.bidang,
      role,
      roleLabel: cleanText(match.roleLabel, 100) || ROLE_LABELS[role] || preset.roleLabel,
      active: typeof match.active === 'boolean' ? match.active : preset.active,
    };
  });
}

export async function fetchPublicPortalSummary(): Promise<PublicPortalSummary> {
  const path = 'public_summary/portal';
  try {
    const snap = await getDoc(doc(db, 'public_summary', 'portal'));
    if (!snap.exists()) {
      return {
        demoMode: false,
        databaseConnected: true,
        indikator: {
          standarLayananLabel: 'Maks. 1 Hari Kerja',
          antreanTindakLanjut: 0,
          melewati1HariKerja: 0,
          keterlambatanPengembalian: 0,
          totalPermohonanAktif: 0,
          suratIzinTerbit: 0,
        },
        pengingatAktif: [],
        akunUjiCoba: OFFICIAL_ROLE_DIRECTORY,
      };
    }
    const d = snap.data() as Record<string, unknown>;
    const rawReminders = Array.isArray(d.pengingatAktif) ? (d.pengingatAktif as PublicServiceReminder[]) : [];
    const normalizedReminders = rawReminders.map((item) => ({
      ...item,
      bidangPemohon: normalizeLegacyBidang(item.bidangPemohon || ''),
      targetRoleLabel: normalizeLegacyBidang(item.targetRoleLabel || ''),
    }));

    return {
      demoMode: false,
      databaseConnected: true,
      indikator: {
        standarLayananLabel: String(d.standarLayananLabel || 'Maks. 1 Hari Kerja'),
        antreanTindakLanjut: Number(d.antreanTindakLanjut || 0),
        melewati1HariKerja: Number(d.melewati1HariKerja || 0),
        keterlambatanPengembalian: Number(d.keterlambatanPengembalian || 0),
        totalPermohonanAktif: Number(d.totalPermohonanAktif || 0),
        suratIzinTerbit: Number(d.suratIzinTerbit || 0),
      },
      pengingatAktif: normalizedReminders,
      akunUjiCoba: mergePublicAccountsDirectory(d.akunPublik),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function verifyTtePublic(params: {
  code?: string;
  hash?: string;
  qr?: string;
}): Promise<TteVerificationResult> {
  let searchCode = cleanText(params.code, 120);
  const hash = cleanText(params.hash, 128).toLowerCase();
  const qr = cleanText(params.qr, 240);

  if (!searchCode && qr) {
    if (qr.includes('SIPAS-TTE|')) {
      searchCode = qr.split('|')[1] || '';
    } else if (qr.includes('code=')) {
      const m = qr.match(/code=([^&\s]+)/);
      if (m) searchCode = decodeURIComponent(m[1]);
    } else {
      searchCode = qr;
    }
  }

  searchCode = searchCode.trim().toUpperCase();

  if (!searchCode && !hash) {
    return {
      valid: false,
      message: 'Masukkan Kode Verifikasi TTE, Sidik Hash SHA-256, atau data QR Code.',
    };
  }

  if (!searchCode && hash) {
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      return {
        valid: false,
        message: 'Format sidik hash SHA-256 harus 64 karakter heksadesimal.',
      };
    }
    try {
      const hashSnap = await getDoc(doc(db, 'tte_hashes', hash));
      if (!hashSnap.exists()) {
        return {
          valid: false,
          message: 'Sidik SHA-256 tidak ditemukan pada arsip resmi SIPAS DISPERSIP.',
        };
      }
      searchCode = String(hashSnap.data()?.kodeVerifikasi || '');
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `tte_hashes/${hash}`);
    }
  }

  if (!searchCode || !/^[a-zA-Z0-9_-]+$/.test(searchCode)) {
    return {
      valid: false,
      message: 'Format kode verifikasi TTE tidak valid.',
    };
  }

  try {
    const regSnap = await getDoc(doc(db, 'tte_registry', searchCode));
    if (!regSnap.exists()) {
      return {
        valid: false,
        message: 'Kode verifikasi atau sidik SHA-256 tidak ditemukan pada arsip resmi SIPAS DISPERSIP.',
      };
    }
    const d = regSnap.data() as Record<string, unknown>;
    return {
      valid: true,
      message:
        'DOKUMEN SAH & TERVERIFIKASI — Integritas dokumen dan tanda tangan Kepala Dinas sesuai arsip resmi Firestore SIPAS DISPERSIP.',
      data: {
        nomorPermohonan: String(d.nomorPermohonan || ''),
        nomorSuratIzin: String(d.nomorSuratIzin || ''),
        kodeVerifikasi: String(d.kodeVerifikasi || ''),
        hashSha256: String(d.hashSha256 || ''),
        metode: d.metode === 'Manual' ? 'Manual' : 'TTE',
        namaKepalaDinas: String(d.namaKepalaDinas || ''),
        nipKepalaDinas: String(d.nipKepalaDinas || ''),
        waktuPengesahan: String(d.waktuPengesahan || ''),
        unitPemohon: String(d.unitPemohon || ''),
        namaBarang: String(d.namaBarang || ''),
        nibarEbmd: String(d.nibarEbmd || ''),
        jumlahUnit: Number(d.jumlahUnit || 1),
        waktuMulai: String(d.waktuMulai || ''),
        waktuSelesai: String(d.waktuSelesai || ''),
        lokasiPenggunaan: String(d.lokasiPenggunaan || ''),
        catatanKeaslian: String(d.catatanKeaslian || ''),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `tte_registry/${searchCode}`);
  }
}

export async function fetchAssets(): Promise<AssetItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'assets'), where('tersedia', 'in', [true, false]), limit(2000))
    );
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const customFields = sanitizeCustomFields(data.customFields);
        return {
          id: d.id,
          nama: String(data.nama || ''),
          spesifikasi: String(data.spesifikasi || ''),
          nibar: String(data.nibar || ''),
          jumlahTotal: Number(data.jumlahTotal || 1),
          kondisiDefault: data.kondisiDefault === 'Kurang Baik' ? ('Kurang Baik' as const) : ('Baik' as const),
          kategori: String(data.kategori || ''),
          lokasiPenyimpanan: String(data.lokasiPenyimpanan || ''),
          tersedia: data.tersedia !== false,
          aksesPeminjaman: normalizeAssetBorrowScope(data.aksesPeminjaman),
          ...(customFields ? { customFields } : {}),
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'assets');
  }
}

export async function fetchAssetExcelSchema(): Promise<AssetExcelSchemaConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'asset_excel_format'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const columns = Array.isArray(data.columns)
      ? data.columns.map((c) => String(c || '').trim().slice(0, 100)).filter(Boolean).slice(0, 30)
      : [];
    const rawMap = (data.mapping && typeof data.mapping === 'object' ? data.mapping : {}) as Record<string, unknown>;
    const mapping: AssetExcelColumnMapping = {
      nama: cleanText(rawMap.nama, 100),
      spesifikasi: cleanText(rawMap.spesifikasi, 100),
      nibar: cleanText(rawMap.nibar, 100),
      jumlahTotal: cleanText(rawMap.jumlahTotal, 100),
      kondisiDefault: cleanText(rawMap.kondisiDefault, 100),
      kategori: cleanText(rawMap.kategori, 100),
      lokasiPenyimpanan: cleanText(rawMap.lokasiPenyimpanan, 100),
      aksesPeminjaman: cleanText(rawMap.aksesPeminjaman, 100),
      tersedia: cleanText(rawMap.tersedia, 100),
    };
    return {
      fileName: cleanText(data.fileName, 200) || 'format-excel-aset.xlsx',
      sheetName: cleanText(data.sheetName, 120) || 'Sheet1',
      headerRowIndex: Math.max(1, Number(data.headerRowIndex || 1)),
      columns,
      mapping,
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch (err) {
    console.warn('Gagal membaca konfigurasi format Excel aset:', err);
    return null;
  }
}

export async function saveAssetExcelSchema(
  schema: Omit<AssetExcelSchemaConfig, 'updatedAt'>
): Promise<void> {
  const columns = schema.columns
    .map((c) => c.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 30);
  const mapping: Record<string, string> = {};
  for (const [k, v] of Object.entries(schema.mapping)) {
    mapping[k] = typeof v === 'string' ? v.trim().slice(0, 100) : '';
  }
  try {
    await setDoc(doc(db, 'app_config', 'asset_excel_format'), {
      fileName: cleanText(schema.fileName, 200) || 'format-excel-aset.xlsx',
      sheetName: cleanText(schema.sheetName, 120) || 'Sheet1',
      headerRowIndex: Math.max(1, Math.min(100, Number(schema.headerRowIndex || 1))),
      columns,
      mapping,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'app_config/asset_excel_format');
  }
}

export async function clearAssetExcelSchema(): Promise<void> {
  try {
    await deleteDoc(doc(db, 'app_config', 'asset_excel_format'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'app_config/asset_excel_format');
  }
}

export async function fetchActivityLogsForRequest(requestId: string): Promise<ActivityLogEntry[]> {
  const path = `requests/${requestId}/activityLogs`;
  try {
    const snap = await getDocs(query(collection(db, 'requests', requestId, 'activityLogs'), orderBy('timestamp', 'asc'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        timestamp: timestampToIso(data.timestamp),
        actorName: String(data.actorName || ''),
        actorRoleLabel: String(data.actorRoleLabel || ''),
        action: String(data.action || ''),
        detail: String(data.detail || ''),
        immutable: true,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

let legacyBidangMigratedThisSession = false;

async function migrateLegacyBidangInFirestoreIfNeeded(user: AuthUser): Promise<boolean> {
  if (legacyBidangMigratedThisSession) return false;
  if ((user.trueRole || user.role) !== 'admin') return false;
  legacyBidangMigratedThisSession = true;

  let changed = false;
  try {
    const [usersSnap, reqSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'requests'), limit(100))),
    ]);

    const batch = writeBatch(db);
    let batchCount = 0;

    for (const d of usersSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const rawBidang = String(data.bidang || '');
      const rawNama = String(data.nama || '');
      const rawJabatan = String(data.jabatan || '');
      const nextBidang = normalizeLegacyBidang(rawBidang);
      const nextNama = normalizeLegacyBidang(rawNama);
      const nextJabatan = normalizeLegacyJabatan(rawJabatan);
      if (nextBidang !== rawBidang || nextNama !== rawNama || nextJabatan !== rawJabatan) {
        batch.update(d.ref, {
          bidang: nextBidang,
          nama: nextNama,
          jabatan: nextJabatan,
          updatedAt: serverTimestamp(),
        });
        batchCount++;
        changed = true;
      }
    }

    for (const d of reqSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const rawOwnerBidang = String(data.ownerBidang || '');
      const nextOwnerBidang = normalizeLegacyBidang(rawOwnerBidang);
      const f1 = data.formulir1 as Formulir1Data | undefined;
      const rawUnitKerja = f1?.identitas?.unitKerja || '';
      const nextUnitKerja = normalizeLegacyBidang(rawUnitKerja);
      const rawAtasan = f1?.identitas?.namaAtasanLangsung || '';
      const nextAtasan = rawAtasan.startsWith('Kepala ')
        ? `Kepala ${normalizeLegacyBidang(rawAtasan.slice(7))}`
        : rawAtasan;

      if (
        nextOwnerBidang !== rawOwnerBidang ||
        (f1 && (nextUnitKerja !== rawUnitKerja || nextAtasan !== rawAtasan))
      ) {
        batch.update(d.ref, {
          ownerBidang: nextOwnerBidang,
          ...(f1
            ? {
                formulir1: {
                  ...f1,
                  identitas: {
                    ...f1.identitas,
                    unitKerja: nextUnitKerja,
                    namaAtasanLangsung: nextAtasan,
                  },
                },
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        batchCount++;
        changed = true;
      }
    }

    if (batchCount > 0) {
      await batch.commit();
    }

    const portalSnap = await getDoc(doc(db, 'public_summary', 'portal'));
    const portalRaw = portalSnap.exists() ? JSON.stringify(portalSnap.data()) : '';
    const hasLegacyInPortal = Object.keys(LEGACY_BIDANG_MAP).some((oldKey) => portalRaw.includes(oldKey));
    if (changed || hasLegacyInPortal) {
      const freshUsers = await fetchAllUsersAdmin();
      await syncPublicAccountDirectory(freshUsers);
      await syncPublicSummaryAfterChange(user);
    }
  } catch (err) {
    legacyBidangMigratedThisSession = false;
    console.warn('Migrasi otomatis nama bidang lama dilewati:', err);
  }
  return changed;
}

export async function fetchRequestsForUser(user: AuthUser): Promise<LoanRequest[]> {
  const actualRole = user.trueRole || user.role;
  const path = 'requests';
  try {
    if (actualRole === 'admin') {
      await migrateLegacyBidangInFirestoreIfNeeded(user);
    }

    const q =
      actualRole === 'pemohon_eksternal'
        ? query(collection(db, 'requests'), where('ownerUid', '==', user.id), limit(100))
        : actualRole === 'pemohon'
          ? query(collection(db, 'requests'), where('ownerBidang', '==', user.bidang), limit(100))
          : query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(100));

    const snap = await getDocs(q);
    let mapped = snap.docs.map((d) => mapRequestDoc(d.id, d.data() as Record<string, unknown>));

    if (actualRole === 'admin' && user.role === 'pemohon') {
      mapped = mapped.filter((r) => r.ownerBidang === user.bidang);
    } else if (actualRole === 'admin' && user.role === 'pemohon_eksternal') {
      mapped = mapped.filter((r) => Boolean(r.formulir1.eksternal?.isExternal) || r.ownerUserId === user.id);
    }
    return mapped.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchNotificationsForUser(user: AuthUser): Promise<AppNotification[]> {
  const actualRole = user.trueRole || user.role;
  const path = 'notifications';
  try {
    const q =
      actualRole === 'admin' && user.role === 'admin'
        ? query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50))
        : user.role === 'pemohon_eksternal'
          ? query(collection(db, 'notifications'), where('recipientKey', '==', `uid:${user.id}`), limit(50))
          : user.role === 'pemohon'
            ? query(collection(db, 'notifications'), where('recipientKey', '==', `bidang:${user.bidang}`), limit(50))
            : query(collection(db, 'notifications'), where('recipientKey', '==', `role:${user.role}`), limit(50));

    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          targetUserId: String(data.targetUserId || ''),
          targetRole: (data.targetRole as UserRole) || 'pemohon',
          requestId: String(data.requestId || ''),
          nomorPermohonan: String(data.nomorPermohonan || ''),
          title: String(data.title || ''),
          message: String(data.message || ''),
          severity: (data.severity as 'info' | 'warning' | 'critical') || 'info',
          createdAt: timestampToIso(data.createdAt),
          read: Boolean(data.read),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(list: AppNotification[]): Promise<void> {
  const unread = list.filter((n) => !n.read).slice(0, 50);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

async function syncPublicSummaryAfterChange(user: AuthUser, mutatedRequest?: LoanRequest, deletedId?: string): Promise<void> {
  const actualRole = user.trueRole || user.role;
  const portalRef = doc(db, 'public_summary', 'portal');
  try {
    const portalSnap = await getDoc(portalRef);
    const current = portalSnap.exists() ? (portalSnap.data() as Record<string, unknown>) : null;
    const preservedAccounts =
      current && Array.isArray(current.akunPublik) && current.akunPublik.length <= 20
        ? { akunPublik: current.akunPublik }
        : {};

    if (actualRole !== 'pemohon' && actualRole !== 'pemohon_eksternal') {
      const snap = await getDocs(query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(100)));
      const all = snap.docs.map((d) => mapRequestDoc(d.id, d.data() as Record<string, unknown>));
      const payload = buildPublicSummaryPayload(all);
      await setDoc(portalRef, { ...payload, ...preservedAccounts, updatedAt: serverTimestamp() });
      return;
    }

    const terminal: RequestStatus[] = ['Ditolak', 'Tidak Dapat Diproses', 'Selesai / Dikembalikan'];
    const currentAntrean = Math.max(0, Number(current?.antreanTindakLanjut || 0));
    const nextAntrean =
      mutatedRequest && !deletedId && !terminal.includes(mutatedRequest.status)
        ? Math.max(1, currentAntrean)
        : currentAntrean;

    await setDoc(portalRef, {
      standarLayananLabel: 'Maks. 1 Hari Kerja',
      antreanTindakLanjut: nextAntrean,
      melewati1HariKerja: Math.max(0, Number(current?.melewati1HariKerja || 0)),
      keterlambatanPengembalian: Math.max(0, Number(current?.keterlambatanPengembalian || 0)),
      totalPermohonanAktif: Math.max(nextAntrean, Number(current?.totalPermohonanAktif || 0)),
      suratIzinTerbit: Number.isFinite(Number(current?.suratIzinTerbit || 0))
        ? Math.max(0, Number(current?.suratIzinTerbit || 0))
        : 0,
      pengingatAktif: [],
      ...preservedAccounts,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Sinkronisasi ringkasan portal publik dilewati:', err);
  }
}

async function appendAuditAndNotify(params: {
  requestId: string;
  user: AuthUser;
  action: string;
  detail: string;
  notify?: {
    targetRole: UserRole;
    targetBidang: string;
    targetUserId?: string;
    nomorPermohonan: string;
    title: string;
    message: string;
    severity: 'info' | 'warning' | 'critical';
  }[];
}) {
  const logId = `log_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'requests', params.requestId, 'activityLogs', logId), {
      actorUid: params.user.id,
      actorName: cleanText(params.user.nama, 150),
      actorRoleLabel: cleanText(params.user.roleLabel, 100),
      action: cleanText(params.action, 150),
      detail: cleanText(params.detail, 800),
      immutable: true,
      timestamp: serverTimestamp(),
    });

    for (const n of params.notify || []) {
      const notifId = `notif_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
      const recipientKey =
        n.targetRole === 'pemohon_eksternal'
          ? `uid:${n.targetUserId || ''}`
          : n.targetRole === 'pemohon'
            ? `bidang:${n.targetBidang}`
            : `role:${n.targetRole}`;
      batch.set(doc(db, 'notifications', notifId), {
        recipientKey,
        targetUserId: n.targetUserId || '',
        targetRole: n.targetRole,
        targetBidang: cleanText(n.targetBidang, 200),
        requestId: params.requestId,
        nomorPermohonan: cleanText(n.nomorPermohonan, 64),
        title: cleanText(n.title, 160),
        message: cleanText(n.message, 600),
        severity: n.severity,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `requests/${params.requestId}/activityLogs`);
  }
}

function sanitizeFormulir1Payload(f1: Formulir1Data, fallbackBidang: string): Formulir1Data {
  const assetIdClean = cleanText(f1.barang.assetId, 64);
  const extClean: ExternalApplicantInfo | undefined = f1.eksternal?.isExternal
    ? {
        isExternal: true,
        namaLembaga: cleanText(f1.eksternal.namaLembaga, 200),
        alamatLembaga: cleanText(f1.eksternal.alamatLembaga, 300),
        nomorSuratPermohonan: cleanText(f1.eksternal.nomorSuratPermohonan, 100) || '-',
        perihalSurat: cleanText(f1.eksternal.perihalSurat, 250),
        jumlahPeserta: cleanText(f1.eksternal.jumlahPeserta, 150) || '-',
        rundownRingkas: cleanText(f1.eksternal.rundownRingkas, 1200) || '-',
        lampiranKeterangan: cleanText(f1.eksternal.lampiranKeterangan, 300) || '-',
      }
    : undefined;

  const unitKerja = cleanText(f1.identitas.unitKerja, 200) || extClean?.namaLembaga || fallbackBidang;
  const nip = cleanText(f1.identitas.nip, 50) || (extClean ? '-' : '');
  const namaAtasanLangsung =
    cleanText(f1.identitas.namaAtasanLangsung, 150) || (extClean ? extClean.namaLembaga : '');

  return {
    identitas: {
      nama: cleanText(f1.identitas.nama, 150),
      nip,
      jabatan: cleanText(f1.identitas.jabatan, 150),
      unitKerja,
      nomorWa: cleanText(f1.identitas.nomorWa, 40),
      namaAtasanLangsung,
    },
    barang: {
      ...(assetIdClean ? { assetId: assetIdClean } : {}),
      namaSpesifikasiBarang: cleanText(f1.barang.namaSpesifikasiBarang, 300),
      nibarEbmd: cleanText(f1.barang.nibarEbmd, 80) || (extClean ? '-' : ''),
      jumlahUnit: Math.max(1, Math.min(50, Number(f1.barang.jumlahUnit || 1))),
      kondisi: cleanText(f1.barang.kondisi, 80) || 'Baik',
      keperluan: cleanText(f1.barang.keperluan, 500),
      waktuMulai: cleanText(f1.barang.waktuMulai, 64),
      waktuSelesai: cleanText(f1.barang.waktuSelesai, 64),
      lokasiPenggunaan: cleanText(f1.barang.lokasiPenggunaan, 200),
      keterangan: cleanText(f1.barang.keterangan, 500),
    },
    ...(extClean ? { eksternal: extClean } : {}),
    komitmenDicentang: [true, true, true, true, true, true],
    tandaTanganPemohon: f1.tandaTanganPemohon,
    tanggalPengajuan: cleanText(f1.tanggalPengajuan, 64) || new Date().toISOString(),
  };
}

function assertValidFormulir1Fields(f1: Formulir1Data): void {
  if (!f1.identitas.nama) throw new Error('Nama lengkap pemohon wajib diisi.');
  if (!f1.identitas.nip) throw new Error('NIP / Nomor Identitas pemohon wajib diisi (isi "-" jika non-ASN).');
  if (!f1.identitas.jabatan) throw new Error('Jabatan pemohon wajib diisi.');
  if (!f1.identitas.unitKerja) throw new Error('Unit kerja / lembaga pemohon wajib diisi.');
  if (!f1.identitas.nomorWa) throw new Error('Nomor WA pemohon wajib diisi.');
  if (!f1.identitas.namaAtasanLangsung) throw new Error('Nama atasan / pimpinan lembaga wajib diisi.');
  if (f1.eksternal?.isExternal) {
    if (!f1.eksternal.namaLembaga || f1.eksternal.namaLembaga.length < 2) {
      throw new Error('Nama lembaga / komunitas / instansi asal wajib diisi.');
    }
    if (!f1.eksternal.alamatLembaga || f1.eksternal.alamatLembaga.length < 2) {
      throw new Error('Alamat lembaga / pemohon eksternal wajib diisi.');
    }
    if (!f1.eksternal.perihalSurat || f1.eksternal.perihalSurat.length < 2) {
      throw new Error('Perihal surat permohonan wajib diisi.');
    }
  }
  if (!f1.barang.namaSpesifikasiBarang) throw new Error('Nama dan spesifikasi barang/tempat wajib diisi.');
  if (!f1.barang.nibarEbmd) throw new Error('NIBAR e-BMD wajib diisi (isi "-" jika tidak tersedia).');
  if (!f1.barang.keperluan) throw new Error('Keperluan peminjaman wajib diisi.');
  if (!f1.barang.lokasiPenggunaan) throw new Error('Lokasi penggunaan fasilitas wajib diisi.');
}

export async function createLoanRequest(
  user: AuthUser,
  rawFormulir1: Formulir1Data,
  assets: AssetItem[],
  currentRequests: LoanRequest[]
): Promise<LoanRequest> {
  const f1 = sanitizeFormulir1Payload(rawFormulir1, user.bidang);
  assertValidFormulir1Fields(f1);

  const effectiveAssets = assets.length > 0 ? assets : DEFAULT_SAMPLE_ASSETS;
  const conflict = checkScheduleConflictFromLists(
    effectiveAssets,
    currentRequests,
    f1.barang.assetId,
    f1.barang.namaSpesifikasiBarang,
    f1.barang.waktuMulai,
    f1.barang.waktuSelesai,
    f1.barang.jumlahUnit
  );
  if (conflict.conflict) {
    throw new Error(conflict.message);
  }

  if (f1.barang.assetId && /^ast_\d{2}$/.test(f1.barang.assetId) && !assets.some((a) => a.id === f1.barang.assetId)) {
    await seedSampleAssetsOnly(assets);
  }

  const now = new Date();
  const seq = currentRequests.length + 1;
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 3).toUpperCase();
  const nomorPermohonan = `${String(seq).padStart(3, '0')}-${suffix}/PINJAM/${toRomanMonth(now.getMonth() + 1)}/${now.getFullYear()}`;
  const reqId = `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const ownerBidang =
    f1.eksternal?.isExternal
      ? f1.eksternal.namaLembaga
      : user.role === 'pemohon'
        ? user.bidang
        : f1.identitas.unitKerja;
  const nowIso = now.toISOString();

  const docData = {
    nomorPermohonan,
    ownerUid: user.id,
    ownerBidang,
    status: 'Diajukan' as RequestStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    formulir1: { ...f1, tanggalPengajuan: nowIso },
  };

  try {
    await setDoc(doc(db, 'requests', reqId), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `requests/${reqId}`);
  }

  const createdReq: LoanRequest = enrichWithSla({
    id: reqId,
    nomorPermohonan,
    ownerUserId: user.id,
    ownerBidang,
    status: 'Diajukan',
    createdAt: nowIso,
    updatedAt: nowIso,
    formulir1: { ...f1, tanggalPengajuan: nowIso },
    activityLog: [],
  });

  await appendAuditAndNotify({
    requestId: reqId,
    user,
    action: f1.eksternal?.isExternal ? 'Pengajuan Formulir 1 (Luar Instansi)' : 'Pengajuan Formulir 1',
    detail: `Permohonan ${nomorPermohonan} untuk "${f1.barang.namaSpesifikasiBarang}" (${f1.barang.jumlahUnit} unit) diajukan oleh ${ownerBidang}.`,
    notify: [
      {
        targetRole: 'pengurus_barang',
        targetBidang: 'Subbagian Umum dan Kepegawaian',
        nomorPermohonan,
        title: f1.eksternal?.isExternal
          ? 'Permohonan Baru dari Luar Instansi (Formulir 1)'
          : 'Permohonan Peminjaman Baru (Formulir 1)',
        message: `${ownerBidang} mengajukan ${nomorPermohonan} (${f1.barang.namaSpesifikasiBarang}). Harap verifikasi Formulir 2A dalam <= 1 hari kerja.`,
        severity: 'info',
      },
    ],
  });

  await syncPublicSummaryAfterChange(user, createdReq);
  return createdReq;
}

export async function updateFormulir1(
  user: AuthUser,
  existingReq: LoanRequest,
  rawFormulir1: Formulir1Data,
  assets: AssetItem[],
  currentRequests: LoanRequest[]
): Promise<LoanRequest> {
  const f1 = sanitizeFormulir1Payload(rawFormulir1, existingReq.ownerBidang);
  assertValidFormulir1Fields(f1);

  const effectiveAssets = assets.length > 0 ? assets : DEFAULT_SAMPLE_ASSETS;
  const conflict = checkScheduleConflictFromLists(
    effectiveAssets,
    currentRequests,
    f1.barang.assetId,
    f1.barang.namaSpesifikasiBarang,
    f1.barang.waktuMulai,
    f1.barang.waktuSelesai,
    f1.barang.jumlahUnit,
    existingReq.id
  );
  if (conflict.conflict) {
    throw new Error(conflict.message);
  }

  if (f1.barang.assetId && /^ast_\d{2}$/.test(f1.barang.assetId) && !assets.some((a) => a.id === f1.barang.assetId)) {
    await seedSampleAssetsOnly(assets);
  }

  const wasReturned = existingReq.status === 'Dikembalikan untuk Dilengkapi';
  const nextFormulir1: Formulir1Data = {
    ...f1,
    tanggalPengajuan: existingReq.formulir1.tanggalPengajuan,
  };

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir1: nextFormulir1,
      status: 'Diajukan',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir1: nextFormulir1,
    status: 'Diajukan',
    updatedAt: new Date().toISOString(),
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: wasReturned ? 'Perbaikan & Pengajuan Ulang Formulir 1' : 'Pembaruan Manual Formulir 1',
    detail: `Data Formulir 1 diperbarui oleh ${user.nama}.`,
    notify: wasReturned
      ? [
          {
            targetRole: 'pengurus_barang',
            targetBidang: 'Subbagian Umum dan Kepegawaian',
            nomorPermohonan: existingReq.nomorPermohonan,
            title: 'Perbaikan Formulir 1 Diajukan Ulang',
            message: `Berkas ${existingReq.nomorPermohonan} telah dilengkapi pemohon dan siap diverifikasi ulang pada Formulir 2A.`,
            severity: 'info',
          },
        ]
      : [],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir2A(
  user: AuthUser,
  existingReq: LoanRequest,
  payload: Pick<Formulir2AData, 'pemeriksaan' | 'catatan' | 'statusVerifikasi' | 'tandaTanganPengurusBarang'>
): Promise<LoanRequest> {
  const nowIso = new Date().toISOString();
  const f2a: Formulir2AData = {
    pemeriksaan: payload.pemeriksaan.map((p, idx) => ({
      nomor: idx + 1,
      uraian: cleanText(p.uraian, 300),
      hasil: p.hasil === 'Ya' ? 'Ya' : 'Tidak',
    })),
    catatan: cleanText(payload.catatan, 800),
    statusVerifikasi: payload.statusVerifikasi,
    tandaTanganPengurusBarang: payload.tandaTanganPengurusBarang,
    namaPemeriksa: cleanText(user.nama, 150),
    nipPemeriksa: cleanText(user.nip, 50) || '197712102007012018',
    waktuVerifikasi: nowIso,
  };

  let nextStatus: RequestStatus = 'Terverifikasi (Menunggu Persetujuan Kasubbag)';
  if (f2a.statusVerifikasi === 'Dikembalikan untuk dilengkapi') {
    nextStatus = 'Dikembalikan untuk Dilengkapi';
  } else if (f2a.statusVerifikasi === 'Tidak dapat diproses') {
    nextStatus = 'Tidak Dapat Diproses';
  }

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir2A: f2a,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir2A: f2a,
    status: nextStatus,
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: 'Verifikasi Formulir 2A',
    detail: `Status verifikasi: ${f2a.statusVerifikasi}.${f2a.catatan ? ` Catatan: ${f2a.catatan}` : ''}`,
    notify:
      nextStatus === 'Terverifikasi (Menunggu Persetujuan Kasubbag)'
        ? [
            {
              targetRole: 'kasubbag_umpeg',
              targetBidang: 'Subbagian Umum dan Kepegawaian',
              nomorPermohonan: existingReq.nomorPermohonan,
              title: 'Menunggu Persetujuan Formulir 2B',
              message: `Berkas ${existingReq.nomorPermohonan} telah diverifikasi Pengurus Barang (Dapat diproses).`,
              severity: 'info',
            },
          ]
        : [
            {
              targetRole: (existingReq.formulir1.eksternal?.isExternal ? 'pemohon_eksternal' : 'pemohon') as UserRole,
              targetBidang: existingReq.ownerBidang,
              targetUserId: existingReq.ownerUserId,
              nomorPermohonan: existingReq.nomorPermohonan,
              title:
                nextStatus === 'Dikembalikan untuk Dilengkapi'
                  ? 'Permohonan Dikembalikan untuk Dilengkapi'
                  : 'Permohonan Tidak Dapat Diproses',
              message: `Berkas ${existingReq.nomorPermohonan}: ${f2a.catatan || f2a.statusVerifikasi}.`,
              severity: nextStatus === 'Dikembalikan untuk Dilengkapi' ? 'warning' : 'critical',
            },
          ],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir2B(
  user: AuthUser,
  existingReq: LoanRequest,
  payload: Pick<Formulir2BData, 'keputusan' | 'alasanAtauSyarat' | 'tandaTanganKasubbag'>
): Promise<LoanRequest> {
  const nowIso = new Date().toISOString();
  const alasanAtauSyarat = cleanText(payload.alasanAtauSyarat, 800);
  const f2b: Formulir2BData = {
    keputusan: payload.keputusan,
    alasanAtauSyarat,
    tandaTanganKasubbag: payload.tandaTanganKasubbag,
    namaPejabat: cleanText(user.nama, 150),
    nipPejabat: cleanText(user.nip, 50) || '198212042009032008',
    waktuPersetujuan: nowIso,
  };

  const rejected = f2b.keputusan === 'Ditolak';
  const nextStatus: RequestStatus = rejected
    ? 'Ditolak'
    : 'Disetujui (Proses Paraf & Pengesahan Surat Izin)';

  const f3Draft: Formulir3Data | undefined = rejected
    ? undefined
    : {
        nomorSuratIzin: existingReq.nomorPermohonan,
        syaratKhusus: alasanAtauSyarat || 'Gunakan fasilitas dengan penuh tanggung jawab dan kembalikan tepat waktu.',
        tanggalTerbit: '',
      };

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir2B: f2b,
      ...(f3Draft ? { formulir3: f3Draft } : {}),
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir2B: f2b,
    ...(f3Draft ? { formulir3: f3Draft } : {}),
    status: nextStatus,
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: 'Persetujuan Formulir 2B',
    detail: `Keputusan: ${f2b.keputusan}.${alasanAtauSyarat ? ` Syarat/Alasan: ${alasanAtauSyarat}` : ''}`,
    notify: rejected
      ? [
          {
            targetRole: (existingReq.formulir1.eksternal?.isExternal ? 'pemohon_eksternal' : 'pemohon') as UserRole,
            targetBidang: existingReq.ownerBidang,
            targetUserId: existingReq.ownerUserId,
            nomorPermohonan: existingReq.nomorPermohonan,
            title: 'Permohonan Ditolak (Formulir 2B)',
            message: `Permohonan ${existingReq.nomorPermohonan} ditolak. Alasan: ${alasanAtauSyarat || '-'}`,
            severity: 'critical',
          },
        ]
      : [
          {
            targetRole: 'pengurus_barang',
            targetBidang: 'Subbagian Umum dan Kepegawaian',
            nomorPermohonan: existingReq.nomorPermohonan,
            title: 'Draf Surat Izin Siap Paraf Tahap 1',
            message: `Permohonan ${existingReq.nomorPermohonan} disetujui Kasubbag Umpeg. Mohon bubuhkan paraf tahap 1 pada Formulir 3.`,
            severity: 'info',
          },
        ],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir3Paraf(
  user: AuthUser,
  existingReq: LoanRequest,
  parafDataUrl: string
): Promise<LoanRequest> {
  if (!existingReq.formulir3) {
    throw new Error('Draf Formulir 3 tidak ditemukan.');
  }
  const nowIso = new Date().toISOString();
  const nextF3: Formulir3Data = { ...existingReq.formulir3 };
  let actionLabel = 'Paraf Formulir 3';
  let detail = '';
  let nextNotify: {
    targetRole: UserRole;
    targetBidang: string;
    nomorPermohonan: string;
    title: string;
    message: string;
    severity: 'info' | 'warning' | 'critical';
  }[] = [];

  if (user.role === 'pengurus_barang' || (!nextF3.parafPengurusBarang && user.role === 'admin')) {
    nextF3.parafPengurusBarang = {
      parafDataUrl,
      nama: cleanText(user.nama, 150),
      nip: cleanText(user.nip, 50) || '197712102007012018',
      jabatan: 'Pengurus Barang',
      waktu: nowIso,
    };
    actionLabel = 'Paraf Tahap 1 Formulir 3';
    detail = 'Paraf Pengurus Barang dibubuhkan.';
    nextNotify = [
      {
        targetRole: 'kasubbag_umpeg',
        targetBidang: 'Subbagian Umum dan Kepegawaian',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Menunggu Paraf Tahap 2 Formulir 3',
        message: `Surat Izin ${existingReq.nomorPermohonan} telah diparaf Pengurus Barang. Mohon paraf Kasubbag Umpeg.`,
        severity: 'info',
      },
    ];
  } else if (user.role === 'kasubbag_umpeg' || (nextF3.parafPengurusBarang && !nextF3.parafKasubbagUmpeg && user.role === 'admin')) {
    nextF3.parafKasubbagUmpeg = {
      parafDataUrl,
      nama: cleanText(user.nama, 150),
      nip: cleanText(user.nip, 50) || '198212042009032008',
      jabatan: 'Kasubbag Umum dan Kepegawaian',
      waktu: nowIso,
    };
    actionLabel = 'Paraf Tahap 2 Formulir 3';
    detail = 'Paraf Kasubbag Umum & Kepegawaian dibubuhkan.';
    nextNotify = [
      {
        targetRole: 'sekretaris',
        targetBidang: 'Sekretariat',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Menunggu Paraf Tahap 3 Formulir 3',
        message: `Surat Izin ${existingReq.nomorPermohonan} menunggu paraf tahap 3 dari Sekretaris Dinas.`,
        severity: 'info',
      },
    ];
  } else {
    nextF3.parafSekretaris = {
      parafDataUrl,
      nama: cleanText(user.nama, 150),
      nip: cleanText(user.nip, 50) || '197506142000032005',
      jabatan: 'Sekretaris Dinas',
      waktu: nowIso,
    };
    actionLabel = 'Paraf Tahap 3 Formulir 3';
    detail = 'Paraf Sekretaris Dinas dibubuhkan. Siap pengesahan Kepala Dinas.';
    nextNotify = [
      {
        targetRole: 'kepala_dinas',
        targetBidang: 'Pimpinan Dinas',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Surat Izin Menunggu Pengesahan Akhir',
        message: `Seluruh 3 paraf berjenjang pada ${existingReq.nomorPermohonan} lengkap. Menunggu pengesahan Kepala Dinas.`,
        severity: 'warning',
      },
    ];
  }

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir3: nextF3,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir3: nextF3,
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: actionLabel,
    detail,
    notify: nextNotify,
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir3Pengesahan(
  user: AuthUser,
  existingReq: LoanRequest,
  metode: 'TTE' | 'Manual',
  tandaTanganManualUrl?: string
): Promise<LoanRequest> {
  if (!existingReq.formulir3) {
    throw new Error('Draf Formulir 3 tidak ditemukan.');
  }
  const nowIso = new Date().toISOString();
  const shortHex = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  const kodeVerifikasi = `TTE-DISPERSIP-${new Date().getFullYear()}-${shortHex}`;
  const hashSha256 = await computeCanonicalTteHash(existingReq, existingReq.formulir3, kodeVerifikasi, nowIso);

  const tteData = {
    metode,
    kodeVerifikasi,
    hashSha256,
    qrPayload: `SIPAS-TTE|${kodeVerifikasi}|${existingReq.formulir3.nomorSuratIzin}`,
    waktuPengesahan: nowIso,
    namaKepalaDinas: cleanText(user.nama, 150),
    nipKepalaDinas: cleanText(user.nip, 50) || '196906081997032006',
    ...(metode === 'Manual' && tandaTanganManualUrl ? { tandaTanganManualUrl } : {}),
    catatanKeaslian:
      metode === 'TTE'
        ? 'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin dan sah tanpa tanda tangan basah.'
        : 'Dokumen ini telah disahkan melalui tanda tangan layar Kepala Dinas dan tercatat dengan kode verifikasi integritas SHA-256.',
  };

  const nextF3: Formulir3Data = {
    ...existingReq.formulir3,
    pengesahanKepalaDinas: tteData,
    tanggalTerbit: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', existingReq.id), {
      formulir3: nextF3,
      status: 'Surat Izin Terbit (Siap Serah Terima)',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tte_registry', kodeVerifikasi), {
      nomorPermohonan: existingReq.nomorPermohonan,
      nomorSuratIzin: nextF3.nomorSuratIzin,
      kodeVerifikasi,
      hashSha256,
      metode,
      namaKepalaDinas: tteData.namaKepalaDinas,
      nipKepalaDinas: tteData.nipKepalaDinas,
      waktuPengesahan: nowIso,
      unitPemohon: cleanText(existingReq.formulir1.identitas.unitKerja, 200),
      namaBarang: cleanText(existingReq.formulir1.barang.namaSpesifikasiBarang, 300),
      nibarEbmd: cleanText(existingReq.formulir1.barang.nibarEbmd, 80),
      jumlahUnit: existingReq.formulir1.barang.jumlahUnit,
      waktuMulai: existingReq.formulir1.barang.waktuMulai,
      waktuSelesai: existingReq.formulir1.barang.waktuSelesai,
      lokasiPenggunaan: cleanText(existingReq.formulir1.barang.lokasiPenggunaan, 200),
      catatanKeaslian: tteData.catatanKeaslian,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tte_hashes', hashSha256), {
      kodeVerifikasi,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir3: nextF3,
    status: 'Surat Izin Terbit (Siap Serah Terima)',
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: `Pengesahan Surat Izin (${metode})`,
    detail: `Surat Izin ${nextF3.nomorSuratIzin} resmi diterbitkan. Kode Verifikasi: ${kodeVerifikasi}.`,
    notify: [
      {
        targetRole: 'pengurus_barang',
        targetBidang: 'Subbagian Umum dan Kepegawaian',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Surat Izin Terbit — Siap Serah Terima',
        message: `Surat Izin ${existingReq.nomorPermohonan} telah disahkan Kepala Dinas. Laksanakan serah terima Formulir 4A.`,
        severity: 'info',
      },
      {
        targetRole: (existingReq.formulir1.eksternal?.isExternal ? 'pemohon_eksternal' : 'pemohon') as UserRole,
        targetBidang: existingReq.ownerBidang,
        targetUserId: existingReq.ownerUserId,
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Surat Izin Resmi Telah Terbit',
        message: `Permohonan ${existingReq.nomorPermohonan} telah disahkan Kepala Dinas (${metode}). Silakan lakukan serah terima aset.`,
        severity: 'info',
      },
    ],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir4A(
  user: AuthUser,
  existingReq: LoanRequest,
  payload: Pick<
    Formulir4AData,
    | 'fotoKondisiAwal'
    | 'kondisiFasilitas'
    | 'kelengkapan'
    | 'catatanKondisiAwal'
    | 'namaPenerima'
    | 'tandaTanganPengurusBarang'
    | 'tandaTanganPemohon'
  >
): Promise<LoanRequest> {
  const nowIso = new Date().toISOString();
  const f4a: Formulir4AData = {
    fotoKondisiAwal: payload.fotoKondisiAwal,
    kondisiFasilitas: cleanText(payload.kondisiFasilitas, 120) || 'Baik',
    kelengkapan: cleanText(payload.kelengkapan, 300) || 'Lengkap',
    catatanKondisiAwal: cleanText(payload.catatanKondisiAwal, 600) || 'Kondisi awal lengkap dan laik guna.',
    tandaTanganPengurusBarang: payload.tandaTanganPengurusBarang,
    tandaTanganPemohon: payload.tandaTanganPemohon,
    namaPengurusBarang: cleanText(user.nama, 150),
    nipPengurusBarang: cleanText(user.nip, 50) || '197712102007012018',
    namaPenerima: cleanText(payload.namaPenerima, 150) || existingReq.formulir1.identitas.nama,
    waktuSerahTerima: nowIso,
  };

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir4A: f4a,
      handoverAt: nowIso,
      status: 'Sedang Dipinjam',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir4A: f4a,
    handoverAt: nowIso,
    status: 'Sedang Dipinjam',
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: 'Berita Acara Serah Terima (Formulir 4A)',
    detail: `Aset diserahkan kepada ${f4a.namaPenerima} disertai foto kondisi awal dan tanda tangan kedua pihak.`,
    notify: [
      {
        targetRole: (existingReq.formulir1.eksternal?.isExternal ? 'pemohon_eksternal' : 'pemohon') as UserRole,
        targetBidang: existingReq.ownerBidang,
        targetUserId: existingReq.ownerUserId,
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Serah Terima Aset Selesai (Formulir 4A)',
        message: `Aset pada permohonan ${existingReq.nomorPermohonan} telah diserahterimakan. Mohon kembalikan tepat waktu.`,
        severity: 'info',
      },
    ],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function markReturnByPemohon(user: AuthUser, existingReq: LoanRequest): Promise<LoanRequest> {
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      pemohonMarkedReturn: true,
      pemohonMarkedReturnAt: nowIso,
      status: 'Menunggu Konfirmasi Pengembalian',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    pemohonMarkedReturn: true,
    pemohonMarkedReturnAt: nowIso,
    status: 'Menunggu Konfirmasi Pengembalian',
    updatedAt: nowIso,
  });

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: 'Penandaan Pengembalian oleh Pemohon',
    detail: `Pemohon (${existingReq.ownerBidang}) menandai aset siap/telah dikembalikan ke Pengurus Barang.`,
    notify: [
      {
        targetRole: 'pengurus_barang',
        targetBidang: 'Subbagian Umum dan Kepegawaian',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Pemohon Menandai Pengembalian Aset',
        message: `${existingReq.ownerBidang} menandai pengembalian untuk ${existingReq.nomorPermohonan}. Laksanakan pemeriksaan Formulir 4B.`,
        severity: 'warning',
      },
    ],
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function submitFormulir4B(
  user: AuthUser,
  existingReq: LoanRequest,
  payload: Pick<
    Formulir4BData,
    | 'fotoKondisiAkhir'
    | 'kondisiAkhir'
    | 'kelengkapan'
    | 'catatanKondisiAkhir'
    | 'namaPengembali'
    | 'adaInsiden'
    | 'uraianKejadian'
    | 'tindakanAwal'
    | 'tandaTanganPengurusBarang'
    | 'tandaTanganPemohon'
  >
): Promise<LoanRequest> {
  const nowIso = new Date().toISOString();
  const uraianKejadian = cleanText(payload.uraianKejadian, 800);
  const tindakanAwal = cleanText(payload.tindakanAwal, 800);
  const f4b: Formulir4BData = {
    fotoKondisiAkhir: payload.fotoKondisiAkhir,
    kondisiAkhir: cleanText(payload.kondisiAkhir, 120) || 'Baik',
    kelengkapan: cleanText(payload.kelengkapan, 300) || 'Lengkap',
    catatanKondisiAkhir: cleanText(payload.catatanKondisiAkhir, 600) || 'Barang telah diperiksa kembali.',
    tandaTanganPengurusBarang: payload.tandaTanganPengurusBarang,
    tandaTanganPemohon: payload.tandaTanganPemohon,
    adaInsiden: payload.adaInsiden === 'Ya' ? 'Ya' : 'Tidak',
    uraianKejadian,
    tindakanAwal,
    namaPengurusBarang: cleanText(user.nama, 150),
    nipPengurusBarang: cleanText(user.nip, 50) || '197712102007012018',
    namaPengembali: cleanText(payload.namaPengembali, 150) || existingReq.formulir1.identitas.nama,
    waktuPengembalian: nowIso,
  };

  try {
    await updateDoc(doc(db, 'requests', existingReq.id), {
      formulir4B: f4b,
      returnedAt: nowIso,
      status: 'Selesai / Dikembalikan',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `requests/${existingReq.id}`);
  }

  const updated: LoanRequest = enrichWithSla({
    ...existingReq,
    formulir4B: f4b,
    returnedAt: nowIso,
    status: 'Selesai / Dikembalikan',
    updatedAt: nowIso,
  });

  const notifyList: NonNullable<Parameters<typeof appendAuditAndNotify>[0]['notify']> = [
    {
      targetRole: (existingReq.formulir1.eksternal?.isExternal ? 'pemohon_eksternal' : 'pemohon') as UserRole,
      targetBidang: existingReq.ownerBidang,
      targetUserId: existingReq.ownerUserId,
      nomorPermohonan: existingReq.nomorPermohonan,
      title: 'Pengembalian Aset Dikonfirmasi Selesai',
      message: `Pengembalian ${existingReq.nomorPermohonan} telah dicatat pada Formulir 4B (Insiden: ${f4b.adaInsiden}).`,
      severity: f4b.adaInsiden === 'Ya' ? 'critical' : 'info',
    },
  ];
  if (f4b.adaInsiden === 'Ya') {
    notifyList.push(
      {
        targetRole: 'kasubbag_umpeg',
        targetBidang: 'Subbagian Umum dan Kepegawaian',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Laporan Insiden Pengembalian Aset',
        message: `Tercatat insiden pada pengembalian ${existingReq.nomorPermohonan}: ${uraianKejadian}`,
        severity: 'critical',
      },
      {
        targetRole: 'kepala_dinas',
        targetBidang: 'Pimpinan Dinas',
        nomorPermohonan: existingReq.nomorPermohonan,
        title: 'Laporan Insiden Pengembalian Aset',
        message: `Tercatat insiden pada pengembalian ${existingReq.nomorPermohonan}: ${uraianKejadian}`,
        severity: 'critical',
      }
    );
  }

  await appendAuditAndNotify({
    requestId: existingReq.id,
    user,
    action: 'Berita Acara Pengembalian (Formulir 4B)',
    detail: `Aset diterima kembali. Insiden: ${f4b.adaInsiden}${f4b.adaInsiden === 'Ya' ? ` — ${uraianKejadian}` : ''}.`,
    notify: notifyList,
  });

  await syncPublicSummaryAfterChange(user, updated);
  return updated;
}

export async function deleteLoanRequest(user: AuthUser, requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'requests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `requests/${requestId}`);
  }
  await syncPublicSummaryAfterChange(user, undefined, requestId);
}

// --- Admin Operations ---
export async function fetchAllUsersAdmin(): Promise<PublicUserOption[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => mapUserDocToAuthUser(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

async function syncPublicAccountDirectory(allUsers: PublicUserOption[]): Promise<void> {
  const portalRef = doc(db, 'public_summary', 'portal');
  const akunPublik = OFFICIAL_ROLE_DIRECTORY.slice(0, 20).map((preset) => {
    const presetEmail = (preset.email || buildInstitutionalEmail(preset.username)).toLowerCase();
    const matched =
      allUsers.find((u) => (u.email || '').toLowerCase() === presetEmail) ||
      allUsers.find((u) => u.id === preset.id);

    const src = matched || preset;
    return {
      id: preset.id,
      username: cleanText(src.username, 80) || preset.username,
      nama: cleanText(src.nama, 150) || preset.nama,
      nip: cleanText(src.nip, 50) || '-',
      jabatan: cleanText(src.jabatan, 150),
      bidang: cleanText(src.bidang, 200) || preset.bidang,
      role: src.role,
      roleLabel: cleanText(src.roleLabel, 100) || ROLE_LABELS[src.role] || preset.roleLabel,
      active: Boolean(src.active),
    };
  });

  try {
    const portalSnap = await getDoc(portalRef);
    if (portalSnap.exists()) {
      const current = portalSnap.data() as Record<string, unknown>;
      await setDoc(portalRef, {
        standarLayananLabel: cleanText(current.standarLayananLabel, 80) || 'Maks. 1 Hari Kerja',
        antreanTindakLanjut: Math.max(0, Number(current.antreanTindakLanjut || 0)),
        melewati1HariKerja: Math.max(0, Number(current.melewati1HariKerja || 0)),
        keterlambatanPengembalian: Math.max(0, Number(current.keterlambatanPengembalian || 0)),
        totalPermohonanAktif: Math.max(0, Number(current.totalPermohonanAktif || 0)),
        suratIzinTerbit: Math.max(0, Number(current.suratIzinTerbit || 0)),
        pengingatAktif: [],
        akunPublik,
        updatedAt: serverTimestamp(),
      });
    } else {
      const reqSnap = await getDocs(query(collection(db, 'requests'), orderBy('createdAt', 'desc'), limit(100)));
      const allReqs = reqSnap.docs.map((d) => mapRequestDoc(d.id, d.data() as Record<string, unknown>));
      const payload = buildPublicSummaryPayload(allReqs);
      await setDoc(portalRef, { ...payload, akunPublik, updatedAt: serverTimestamp() });
    }
  } catch (err) {
    console.warn('Sinkronisasi direktori akun publik dilewati:', err);
  }
}

export async function updateUserAdmin(
  target: PublicUserOption,
  updates: Partial<{
    username: string;
    nama: string;
    nip: string;
    jabatan: string;
    bidang: string;
    role: UserRole;
    active: boolean;
  }>
): Promise<void> {
  const cleanNama = updates.nama !== undefined ? cleanText(updates.nama, 150) : undefined;
  const cleanUsername = updates.username !== undefined ? cleanText(updates.username, 80) : undefined;
  const cleanBidang = updates.bidang !== undefined ? cleanText(updates.bidang, 200) : undefined;

  if (cleanNama !== undefined && cleanNama.length < 2) {
    throw new Error('Nama pengguna minimal harus terdiri dari 2 karakter.');
  }
  if (cleanUsername !== undefined && cleanUsername.length < 2) {
    throw new Error('Identitas login (username) minimal harus terdiri dari 2 karakter.');
  }
  if (cleanBidang !== undefined && cleanBidang.length < 2) {
    throw new Error('Unit bidang minimal harus terdiri dari 2 karakter.');
  }

  const nextRole = updates.role || target.role;
  const nextRoleLabel = ROLE_LABELS[nextRole] || target.roleLabel;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', target.id), {
      ...(cleanUsername !== undefined ? { username: cleanUsername } : {}),
      ...(cleanNama !== undefined ? { nama: cleanNama } : {}),
      ...(updates.nip !== undefined ? { nip: cleanText(updates.nip, 50) } : {}),
      ...(updates.jabatan !== undefined ? { jabatan: cleanText(updates.jabatan, 150) } : {}),
      ...(cleanBidang !== undefined ? { bidang: cleanBidang } : {}),
      ...(updates.role !== undefined ? { role: nextRole, roleLabel: nextRoleLabel } : {}),
      ...(updates.active !== undefined ? { active: Boolean(updates.active) } : {}),
      updatedAt: serverTimestamp(),
    });
    if (updates.role === 'admin' && target.email) {
      batch.set(doc(db, 'admins', target.id), {
        uid: target.id,
        email: target.email,
        createdAt: serverTimestamp(),
      });
    } else if (updates.role && updates.role !== 'admin') {
      batch.delete(doc(db, 'admins', target.id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${target.id}`);
  }

  try {
    const allUsers = await fetchAllUsersAdmin();
    await syncPublicAccountDirectory(allUsers);
  } catch (err) {
    console.warn('Sinkronisasi daftar akun publik setelah pembaruan pengguna dilewati:', err);
  }
}

export async function createAssetAdmin(asset: Omit<AssetItem, 'id' | 'tersedia'>): Promise<void> {
  const assetId = `ast_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
  const nama = cleanText(asset.nama, 200);
  const nibar = cleanText(asset.nibar, 80) || '-';
  if (nama.length < 2) {
    throw new Error('Nama aset minimal 2 karakter.');
  }
  const cleanCustom = sanitizeCustomFields(asset.customFields);
  try {
    await setDoc(doc(db, 'assets', assetId), {
      nama,
      spesifikasi: cleanText(asset.spesifikasi, 300),
      nibar,
      jumlahTotal: Math.max(1, Math.min(100000, Number(asset.jumlahTotal || 1))),
      kondisiDefault: asset.kondisiDefault === 'Kurang Baik' ? 'Kurang Baik' : 'Baik',
      kategori: cleanText(asset.kategori, 100) || 'Fasilitas lainnya',
      lokasiPenyimpanan: cleanText(asset.lokasiPenyimpanan, 200) || 'Gedung Depo Arsip',
      tersedia: true,
      aksesPeminjaman: normalizeAssetBorrowScope(asset.aksesPeminjaman),
      ...(cleanCustom ? { customFields: cleanCustom } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `assets/${assetId}`);
  }
}

export async function toggleAssetAvailabilityAdmin(asset: AssetItem): Promise<void> {
  try {
    await updateDoc(doc(db, 'assets', asset.id), {
      tersedia: !asset.tersedia,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `assets/${asset.id}`);
  }
}

export async function updateAssetAccessScopeAdmin(
  assetId: string,
  aksesPeminjaman: AssetBorrowScope
): Promise<void> {
  try {
    await updateDoc(doc(db, 'assets', assetId), {
      aksesPeminjaman: normalizeAssetBorrowScope(aksesPeminjaman),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `assets/${assetId}`);
  }
}

export async function deleteAssetAdmin(assetId: string): Promise<void> {
  if (!assetId) return;
  try {
    await deleteDoc(doc(db, 'assets', assetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `assets/${assetId}`);
  }
}

export async function deleteAssetsBatchAdmin(assetIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(assetIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  try {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'assets', id));
      }
      await batch.commit();
    }
    return uniqueIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'assets');
  }
}

export async function importAssetsExcelBatchAdmin(
  rows: Array<Omit<AssetItem, 'id'>>,
  existingAssets: AssetItem[],
  mode: 'replace_all' | 'upsert' | 'skip_duplicates' = 'upsert'
): Promise<{ created: number; updated: number; skipped: number; deleted: number }> {
  if (rows.length === 0) {
    return { created: 0, updated: 0, skipped: 0, deleted: 0 };
  }

  type PendingOp =
    | { type: 'create'; id: string; payload: Record<string, unknown> }
    | { type: 'update'; id: string; payload: Record<string, unknown> }
    | { type: 'delete'; id: string };

  const ops: PendingOp[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let deleted = 0;

  if (mode === 'replace_all') {
    for (const oldAsset of existingAssets) {
      ops.push({ type: 'delete', id: oldAsset.id });
      deleted++;
    }
  }

  const byNibar = new Map<string, AssetItem>();
  const byName = new Map<string, AssetItem>();
  if (mode !== 'replace_all') {
    for (const asset of existingAssets) {
      const nibKey = asset.nibar.trim().toLowerCase();
      if (nibKey && nibKey !== '-' && nibKey !== '--' && nibKey !== 'non-nibar') {
        byNibar.set(nibKey, asset);
      }
      const nameKey = asset.nama.trim().toLowerCase();
      if (nameKey) {
        byName.set(nameKey, asset);
      }
    }
  }

  for (const raw of rows) {
    const nama = cleanText(raw.nama, 200);
    if (nama.length < 2) {
      skipped++;
      continue;
    }
    const nibar = cleanText(raw.nibar, 80) || '-';
    const spesifikasi = cleanText(raw.spesifikasi, 300);
    const jumlahTotal = Math.max(1, Math.min(100000, Math.round(Number(raw.jumlahTotal || 1))));
    const kondisiDefault: 'Baik' | 'Kurang Baik' = raw.kondisiDefault === 'Kurang Baik' ? 'Kurang Baik' : 'Baik';
    const kategori = cleanText(raw.kategori, 100) || 'Aset BMD';
    const lokasiPenyimpanan = cleanText(raw.lokasiPenyimpanan, 200) || 'Gedung Depo Arsip';
    const tersedia = raw.tersedia !== false;
    const aksesPeminjaman = normalizeAssetBorrowScope(raw.aksesPeminjaman);
    const cleanCustom = sanitizeCustomFields(raw.customFields);

    const nibKey = nibar.toLowerCase();
    const nameKey = nama.toLowerCase();
    const match =
      mode === 'replace_all'
        ? undefined
        : (nibKey !== '-' && nibKey !== '--' && nibKey !== 'non-nibar' ? byNibar.get(nibKey) : undefined) ||
          byName.get(nameKey);

    if (match) {
      if (mode === 'skip_duplicates') {
        skipped++;
        continue;
      }
      ops.push({
        type: 'update',
        id: match.id,
        payload: {
          nama,
          spesifikasi,
          nibar,
          jumlahTotal,
          kondisiDefault,
          kategori,
          lokasiPenyimpanan,
          tersedia,
          aksesPeminjaman,
          ...(cleanCustom ? { customFields: cleanCustom } : {}),
          updatedAt: serverTimestamp(),
        },
      });
      updated++;
    } else {
      const newId = `ast_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
      const newItem: AssetItem = {
        id: newId,
        nama,
        spesifikasi,
        nibar,
        jumlahTotal,
        kondisiDefault,
        kategori,
        lokasiPenyimpanan,
        tersedia,
        aksesPeminjaman,
        ...(cleanCustom ? { customFields: cleanCustom } : {}),
      };
      if (mode !== 'replace_all') {
        if (nibKey !== '-' && nibKey !== '--' && nibKey !== 'non-nibar') byNibar.set(nibKey, newItem);
        byName.set(nameKey, newItem);
      }
      ops.push({
        type: 'create',
        id: newId,
        payload: {
          nama,
          spesifikasi,
          nibar,
          jumlahTotal,
          kondisiDefault,
          kategori,
          lokasiPenyimpanan,
          tersedia,
          aksesPeminjaman,
          ...(cleanCustom ? { customFields: cleanCustom } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
      created++;
    }
  }

  try {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, 'assets', op.id);
        if (op.type === 'create') {
          batch.set(ref, op.payload);
        } else if (op.type === 'update') {
          batch.update(ref, op.payload);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
    return { created, updated, skipped, deleted };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'assets');
  }
}

export async function provisionOperationalAccountsAdmin(): Promise<{
  created: number;
  existing: number;
  operationNotAllowed: boolean;
}> {
  const secAuth = getSecondaryAuth();
  let created = 0;
  let existing = 0;
  let operationNotAllowed = false;

  const operationalPresets = OFFICIAL_ROLE_DIRECTORY.filter((a) => a.role !== 'admin');

  for (const preset of operationalPresets) {
    const email = preset.email || buildInstitutionalEmail(preset.username);
    const password = preset.demoPasswordHint || 'Dispersip#2026';

    try {
      const cred = await createUserWithEmailAndPassword(secAuth, email, password);
      const uid = cred.user.uid;
      await setDoc(doc(db, 'users', uid), {
        uid,
        username: preset.username,
        email,
        nama: preset.nama,
        nip: preset.nip,
        jabatan: preset.jabatan,
        bidang: preset.bidang,
        role: preset.role,
        roleLabel: preset.roleLabel,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await signOut(secAuth);
      created++;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        operationNotAllowed = true;
        break;
      }
      if (code === 'auth/email-already-in-use') {
        existing++;
        try {
          const signCred = await signInWithEmailAndPassword(secAuth, email, password);
          const uid = signCred.user.uid;
          const snap = await getDoc(doc(db, 'users', uid));
          if (!snap.exists()) {
            await setDoc(doc(db, 'users', uid), {
              uid,
              username: preset.username,
              email,
              nama: preset.nama,
              nip: preset.nip,
              jabatan: preset.jabatan,
              bidang: preset.bidang,
              role: preset.role,
              roleLabel: preset.roleLabel,
              active: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await signOut(secAuth);
        } catch {
          // User may already exist with a custom password; keep existing count
        }
      }
    }
  }

  return { created, existing, operationNotAllowed };
}
