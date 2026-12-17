import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { LandingPortal } from './components/LandingPortal';
import { BlankFormsModal } from './components/PrintableForms';
import { TteVerifyModal } from './components/TteVerifyModal';
import { WorkspaceDashboard } from './components/WorkspaceDashboard';
import { OFFICIAL_ROLE_DIRECTORY, ROLE_LABELS } from './constants/officialData';
import { auth } from './firebase';
import {
  ensureUserProfile,
  fetchPublicPortalSummary,
  signInWithGooglePopup,
  signInWithOperationalPassword,
  signOutFirebase,
} from './services/firestoreService';
import type { AuthUser, PublicPortalSummary, PublicUserOption, UserRole } from './types';

function resolvePresetUser(
  role: UserRole,
  bidang?: string,
  directory: readonly PublicUserOption[] = OFFICIAL_ROLE_DIRECTORY
) {
  if (role === 'pemohon') {
    const byBidang = directory.find((u) => u.role === 'pemohon' && u.bidang === bidang);
    if (byBidang) return byBidang;
    return directory.find((u) => u.role === 'pemohon') || null;
  }
  if (role === 'pemohon_eksternal') {
    return {
      id: 'sim_pemohon_eksternal',
      username: 'pemohon.luar',
      nama: 'Perwakilan Lembaga / Komunitas (Simulasi)',
      nip: '-',
      jabatan: 'Ketua / Penanggung Jawab Kegiatan',
      bidang: 'Pemohon Luar Instansi / Umum',
      role: 'pemohon_eksternal' as const,
      roleLabel: ROLE_LABELS.pemohon_eksternal,
      active: true,
    };
  }
  return directory.find((u) => u.role === role) || null;
}

export default function App() {
  const [summary, setSummary] = useState<PublicPortalSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [authReady, setAuthReady] = useState(false);
  const [, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [baseUser, setBaseUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState('');

  const [simulatedView, setSimulatedView] = useState<{ role: UserRole; bidang?: string } | null>(null);

  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyInitialCode, setVerifyInitialCode] = useState('');

  const [blankModalOpen, setBlankModalOpen] = useState(false);
  const [blankInitialForm, setBlankInitialForm] = useState<1 | 2 | 3 | 4>(1);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    setSummaryError('');
    try {
      const data = await fetchPublicPortalSummary();
      setSummary(data);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Gagal terhubung ke layanan database Firebase Firestore.'
      );
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    const params = new URLSearchParams(window.location.search);
    const tteCode = params.get('verify_tte') || params.get('code');
    if (tteCode) {
      setVerifyInitialCode(tteCode);
      setVerifyModalOpen(true);
    }
  }, [loadSummary]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setSimulatedView(null);
      if (!fbUser) {
        setBaseUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const res = await ensureUserProfile(fbUser);

        if (res.rejectedReason || !res.user) {
          await signOutFirebase();
          setBaseUser(null);
          setAuthError(
            res.rejectedReason ||
              'Akun tidak memiliki akses yang sah. Gunakan pilihan akun dan kata sandi, atau Akun Google bagi Pemohon Luar Instansi / Administrator.'
          );
          return;
        }

        if (!res.user.active) {
          await signOutFirebase();
          setBaseUser(null);
          setAuthError('Akun Anda sedang dinonaktifkan oleh Administrator.');
          return;
        }

        setAuthError('');
        setBaseUser(res.user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Gagal memuat profil pengguna dari Firestore.');
        setBaseUser(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const effectiveUser = useMemo<AuthUser | null>(() => {
    if (!baseUser) return null;
    if (baseUser.trueRole === 'admin' && simulatedView) {
      const directory = summary?.akunUjiCoba?.length ? summary.akunUjiCoba : OFFICIAL_ROLE_DIRECTORY;
      const preset = resolvePresetUser(simulatedView.role, simulatedView.bidang, directory);
      return {
        ...baseUser,
        role: simulatedView.role,
        roleLabel: ROLE_LABELS[simulatedView.role] || preset?.roleLabel || baseUser.roleLabel,
        bidang:
          simulatedView.role === 'pemohon'
            ? simulatedView.bidang || preset?.bidang || 'Bidang Pengelolaan Arsip'
            : preset?.bidang || baseUser.bidang,
        nama: simulatedView.role === 'admin' ? baseUser.nama : preset?.nama || baseUser.nama,
        nip: simulatedView.role === 'admin' ? baseUser.nip : preset?.nip || baseUser.nip,
        jabatan: simulatedView.role === 'admin' ? baseUser.jabatan : preset?.jabatan || baseUser.jabatan,
      };
    }
    return baseUser;
  }, [baseUser, simulatedView, summary?.akunUjiCoba]);

  const handlePasswordSignIn = async (selectedAccountId: string, password: string) => {
    setAuthError('');
    await signInWithOperationalPassword(selectedAccountId, password, summary?.akunUjiCoba);
  };

  const refreshCurrentUserProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const res = await ensureUserProfile(auth.currentUser);
      if (res.user) {
        setBaseUser(res.user);
      }
      await loadSummary();
    } catch {
      // ignore non-fatal profile refresh error
    }
  }, [loadSummary]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    await signInWithGooglePopup();
  };

  const handleLogout = async () => {
    setSimulatedView(null);
    setAuthError('');
    await signOutFirebase();
    setBaseUser(null);
    void loadSummary();
  };

  const handleSwitchSimulatedRole = (role: UserRole, bidang?: string) => {
    if (baseUser?.trueRole !== 'admin') return;
    if (role === 'admin') {
      setSimulatedView(null);
    } else {
      setSimulatedView({ role, bidang });
    }
  };

  const handleOpenVerifyTte = (code?: string) => {
    setVerifyInitialCode(code || '');
    setVerifyModalOpen(true);
  };

  const handleOpenBlankForms = (formNum?: 1 | 2 | 3 | 4) => {
    setBlankInitialForm(formNum || 1);
    setBlankModalOpen(true);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-sm text-slate-600">
        Memeriksa sesi autentikasi SIPAS DISPERSIP...
      </div>
    );
  }

  return (
    <>
      <div className={blankModalOpen || verifyModalOpen ? 'no-print' : ''}>
        {effectiveUser ? (
          <WorkspaceDashboard
            user={effectiveUser}
            demoMode={summary?.demoMode ?? false}
            onLogout={() => void handleLogout()}
            onOpenVerifyTte={handleOpenVerifyTte}
            onOpenBlankForms={handleOpenBlankForms}
            onSwitchSimulatedRole={baseUser?.trueRole === 'admin' ? handleSwitchSimulatedRole : undefined}
            onCurrentUserUpdated={refreshCurrentUserProfile}
          />
        ) : (
          <LandingPortal
            summary={summary}
            loadingSummary={loadingSummary}
            summaryError={summaryError}
            onRetrySummary={() => void loadSummary()}
            onPasswordSignIn={handlePasswordSignIn}
            onGoogleSignIn={handleGoogleSignIn}
            authError={authError}
            onOpenVerifyTte={() => handleOpenVerifyTte()}
            onOpenBlankForms={handleOpenBlankForms}
          />
        )}
      </div>

      <TteVerifyModal
        key={verifyModalOpen ? verifyInitialCode || 'open' : 'closed'}
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        initialQuery={verifyInitialCode}
      />

      <BlankFormsModal
        key={blankModalOpen ? `blank_${blankInitialForm}` : 'blank_closed'}
        isOpen={blankModalOpen}
        onClose={() => setBlankModalOpen(false)}
        initialForm={blankInitialForm}
      />
    </>
  );
}
