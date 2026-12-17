import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  HelpCircle,
  KeyRound,
  LogIn,
  MapPin,
  Menu,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ALUR_RESMI_TAHAPAN,
  BOOTSTRAP_ADMIN_EMAIL,
  formatTanggalSingkat,
  OFFICIAL_ROLE_DIRECTORY,
} from '../constants/officialData';
import { OFFICIAL_ASSETS_SEED } from '../services/seedData';
import type { PublicPortalSummary, PublicUserOption } from '../types';
import { LiveDateTimeTicker } from './LiveDateTimeTicker';
import { BanjarmasinCrestSvg } from './OfficialCrest';
import { RequestsRunningTicker } from './RequestsRunningTicker';

interface LandingPortalProps {
  summary: PublicPortalSummary | null;
  loadingSummary: boolean;
  summaryError?: string;
  onRetrySummary?: () => void;
  onPasswordSignIn: (selectedAccountId: string, password: string) => Promise<void>;
  onGoogleAdminSignIn: () => Promise<void>;
  authError?: string;
  onOpenVerifyTte: () => void;
  onOpenBlankForms: (formNum?: 1 | 2 | 3 | 4) => void;
}

const DEPO_ARSIP_PHOTO = '/assets/aistudio/Depo-Arsip-Depan-00_39a64ea5.jpg';

function buildCredentialsPlainText(accounts: PublicUserOption[]): string {
  const header = [
    'DAFTAR USERNAME & KATA SANDI AKUN SIPAS DISPERSIP KOTA BANJARMASIN',
    '==================================================================',
    '',
  ];
  const lines = accounts.map((acc, idx) => {
    const authInfo =
      acc.role === 'admin'
        ? `Masuk dengan Akun Google (${BOOTSTRAP_ADMIN_EMAIL})`
        : `Kata Sandi: ${acc.demoPasswordHint || 'Dispersip#2026'}`;
    return `${idx + 1}. ${acc.roleLabel} — ${acc.nama}\n   Username : ${acc.username}\n   Email    : ${acc.email || '-'}\n   Akses    : ${authInfo}`;
  });
  return [...header, ...lines, '', 'Catatan: Pengelola dapat mengubah nama & identitas login melalui Panel Administrator.'].join('\n');
}

export const LandingPortal: React.FC<LandingPortalProps> = ({
  summary,
  loadingSummary,
  summaryError,
  onRetrySummary,
  onPasswordSignIn,
  onGoogleAdminSignIn,
  authError,
  onOpenVerifyTte,
  onOpenBlankForms,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [loginIdentifier, setLoginIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginLoading, setLoginLoading] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [preparedNote, setPreparedNote] = useState<string>('');
  const [queueTab, setQueueTab] = useState<'baru' | 'semua'>('baru');
  const [showCredentialsTable, setShowCredentialsTable] = useState<boolean>(false);
  const [copiedCreds, setCopiedCreds] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [assetFilter, setAssetFilter] = useState<'Semua' | 'Ruang & Gedung' | 'Kendaraan' | 'Perangkat & Audio'>('Semua');
  const [showAllAssets, setShowAllAssets] = useState<boolean>(false);

  const loginSectionRef = useRef<HTMLDivElement | null>(null);
  const accountSelectRef = useRef<HTMLSelectElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const accounts = summary?.akunUjiCoba?.length ? summary.akunUjiCoba : OFFICIAL_ROLE_DIRECTORY;
  const pejabatAccounts = accounts.filter((a) =>
    ['pengurus_barang', 'kasubbag_umpeg', 'sekretaris', 'kepala_dinas'].includes(a.role)
  );
  const bidangAccounts = accounts.filter((a) => a.role === 'pemohon');
  const adminAccounts = accounts.filter((a) => a.role === 'admin');

  const normalizedIdentifier = loginIdentifier.trim().toLowerCase();
  const matchedByIdentifier = normalizedIdentifier
    ? accounts.find(
        (a) =>
          a.username.toLowerCase() === normalizedIdentifier ||
          (a.email || '').toLowerCase() === normalizedIdentifier ||
          a.id.toLowerCase() === normalizedIdentifier
      ) || null
    : null;

  const selectedAccount = accounts.find((a) => a.id === selectedUserId) || matchedByIdentifier;
  const isAdminSelected =
    selectedAccount?.role === 'admin' || normalizedIdentifier === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  const allActiveItems = summary?.pengingatAktif || [];
  const newlySubmittedItems = allActiveItems.filter((item) => item.status === 'Diajukan');
  const displayedQueueItems = queueTab === 'baru' ? newlySubmittedItems : allActiveItems;

  const borrowedAssetNames = new Set(
    allActiveItems
      .filter((item) => item.status === 'Sedang Dipinjam' || item.status === 'Menunggu Konfirmasi Pengembalian')
      .map((item) => item.namaAset.toLowerCase())
  );

  const filteredFacilities = OFFICIAL_ASSETS_SEED.filter((asset) => {
    const kat = asset.kategori.toLowerCase();
    if (assetFilter === 'Ruang & Gedung') return kat.includes('ruang') || kat.includes('rumah');
    if (assetFilter === 'Kendaraan') return kat.includes('kendaraan') || kat.includes('operasional');
    if (assetFilter === 'Perangkat & Audio') {
      return !kat.includes('ruang') && !kat.includes('rumah') && !kat.includes('kendaraan');
    }
    return true;
  });

  const visibleFacilities = showAllAssets ? filteredFacilities : filteredFacilities.slice(0, 6);

  const scrollToLogin = () => {
    loginSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      accountSelectRef.current?.focus();
    }, 320);
  };

  const handlePrepareAccount = (accountId: string, label?: string, fallbackBidang?: string) => {
    const matched =
      accounts.find((a) => a.id === accountId) ||
      accounts.find((a) => a.bidang === label || a.bidang === fallbackBidang || a.roleLabel === label);
    setSelectedUserId(matched ? matched.id : '');
    setLoginIdentifier(matched ? (matched.role === 'admin' ? BOOTSTRAP_ADMIN_EMAIL : matched.username) : '');
    setPassword('');
    setLoginError('');
    if (matched?.role === 'admin') {
      setPreparedNote('Akun Administrator dipilih. Klik "Masuk dengan Akun Google" untuk melanjutkan.');
    } else if (label || matched) {
      const displayLabel = matched ? `${matched.roleLabel} (${matched.username})` : label;
      setPreparedNote(`Akun "${displayLabel}" telah disiapkan. Masukkan kata sandi untuk masuk.`);
    }
    loginSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (matched && matched.role !== 'admin') {
        passwordInputRef.current?.focus();
      } else {
        accountSelectRef.current?.focus();
      }
    }, 300);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    const targetIdentifier = loginIdentifier.trim() || selectedAccount?.id || '';
    if (!targetIdentifier && !isAdminSelected) {
      setLoginError('Pilih akun pengguna atau ketik identitas login (username / email) terlebih dahulu.');
      accountSelectRef.current?.focus();
      return;
    }

    setLoginLoading(true);
    try {
      if (isAdminSelected) {
        await onGoogleAdminSignIn();
      } else {
        await onPasswordSignIn(targetIdentifier, password);
      }
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : isAdminSelected
            ? 'Gagal masuk menggunakan Akun Google Administrator.'
            : 'Gagal masuk dengan kata sandi.'
      );
    } finally {
      setLoginLoading(false);
    }
  };

  const selectAccountFromTable = (acc: PublicUserOption) => {
    setSelectedUserId(acc.id);
    setLoginIdentifier(acc.role === 'admin' ? BOOTSTRAP_ADMIN_EMAIL : acc.username);
    setLoginError('');
    if (acc.role === 'admin') {
      setPassword('');
      setPreparedNote('Akun Administrator dipilih. Gunakan tombol Masuk dengan Akun Google.');
    } else {
      setPassword(acc.demoPasswordHint || '');
      setPreparedNote(`Akun "${acc.nama}" (${acc.username}) telah disiapkan beserta kata sandinya.`);
    }
    loginSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (acc.role !== 'admin') {
        passwordInputRef.current?.focus();
      }
    }, 300);
  };

  const handleDownloadCredentials = () => {
    const content = buildCredentialsPlainText(accounts);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'daftar-akun-sipas-dispersip.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyCredentials = async () => {
    const content = buildCredentialsPlainText(accounts);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedCreds(true);
      window.setTimeout(() => setCopiedCreds(false), 2200);
    } catch {
      handleDownloadCredentials();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: Single row, 3 zones + clean mobile menu */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <a
            href="#beranda"
            onClick={() => setMobileMenuOpen(false)}
            className="text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            SIPAS DISPERSIP
          </a>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600">
            <a
              href="#beranda"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </a>
            <a
              href="#pengajuan-baru"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pengajuan Baru
            </a>
            <a
              href="#fasilitas-bmd"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fasilitas BMD
            </a>
            <a
              href="#alur-resmi"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Layanan
            </a>
            <a
              href="#info-layanan"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Info Layanan
            </a>
            <a
              href="#akses-masuk"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Masuk Akun
            </a>
            <button
              type="button"
              onClick={onOpenVerifyTte}
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Verifikasi TTE
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                scrollToLogin();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk Sistem
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Panel */}
        {mobileMenuOpen && (
          <nav className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 text-sm font-medium text-slate-700">
            <a
              href="#beranda"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Beranda
            </a>
            <a
              href="#pengajuan-baru"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Pengajuan Baru
            </a>
            <a
              href="#fasilitas-bmd"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Fasilitas BMD
            </a>
            <a
              href="#alur-resmi"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Alur Layanan
            </a>
            <a
              href="#info-layanan"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Jam &amp; Info Layanan
            </a>
            <a
              href="#akses-masuk"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              Masuk Akun
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenVerifyTte();
              }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 text-[#0B1F3A] font-semibold cursor-pointer"
            >
              Verifikasi Keaslian TTE
            </button>
          </nav>
        )}
      </header>

      <LiveDateTimeTicker />

      <RequestsRunningTicker
        loading={loadingSummary}
        items={allActiveItems.map((item) => ({
          id: item.requestId,
          nomorPermohonan: item.nomorPermohonan,
          namaAset: item.namaAset,
          bidangPemohon: item.bidangPemohon,
          status: item.status,
          tanggalLabel: item.waktuMulai
            ? formatTanggalSingkat(item.waktuMulai)
            : item.createdAt
              ? formatTanggalSingkat(item.createdAt)
              : undefined,
        }))}
        onSelectItem={(tickerItem) => {
          const matched = allActiveItems.find((a) => a.requestId === tickerItem.id);
          if (matched) {
            handlePrepareAccount(matched.targetAccountId, matched.targetRoleLabel, matched.bidangPemohon);
          } else {
            scrollToLogin();
          }
        }}
      />

      {summary && summary.demoMode && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center gap-2 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Mode Demo</strong> — Sistem belum terhubung ke database Firestore aktif.
            </span>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* 1. Editorial Government Hero + Service Metrics Strip */}
        <section id="beranda" className="bg-white border-b border-slate-200/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
              {/* Left: Institutional Positioning & Public Service Actions */}
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6 lg:py-4">
                <div className="flex items-center gap-3.5 text-xs text-slate-600">
                  <BanjarmasinCrestSvg className="w-9 h-10 shrink-0" />
                  <div className="leading-snug">
                    <p className="font-semibold text-[#0B1F3A]">Pemerintah Kota Banjarmasin</p>
                    <p className="text-slate-500">Dinas Perpustakaan dan Kearsipan</p>
                  </div>
                </div>

                <h1
                  className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-[#0B1F3A] leading-[1.13]"
                  style={{ textWrap: 'balance' }}
                >
                  Sistem Layanan Peminjaman Aset Barang Milik Daerah
                </h1>

                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Portal resmi terpadu untuk permohonan fasilitas kantor, verifikasi berjenjang, penerbitan Surat Izin
                  ber-TTE Kepala Dinas, dan pengawasan serah terima aset secara transparan.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenVerifyTte}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verifikasi Surat Izin</span>
                  </button>
                  <a
                    href="#pengajuan-baru"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0B1F3A] bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Pengajuan Baru</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenBlankForms(1)}
                    className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-slate-600 hover:text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak Blangko</span>
                  </button>
                </div>
              </div>

              {/* Right: Depo Arsip Visual + Masuk ke Ruang Kerja Card Directly Below */}
              <div className="lg:col-span-6 flex flex-col gap-4">
                <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-[200px] sm:h-[225px]">
                  {!imgFailed ? (
                    <img
                      src={DEPO_ARSIP_PHOTO}
                      alt="Gedung Depo Arsip Dinas Perpustakaan dan Kearsipan Kota Banjarmasin"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0B1F3A] to-slate-800 flex flex-col items-center justify-center p-6 text-white text-center">
                      <Building2 className="w-12 h-12 text-amber-400 mb-2" />
                      <p className="font-semibold text-base">Gedung Depo Arsip DISPERSIP Kota Banjarmasin</p>
                      <p className="text-xs text-slate-300 mt-1">Jl. K.S. Tubun RT.05 RW.01 Banjarmasin 70241</p>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1F3A]/90 via-[#0B1F3A]/50 to-transparent px-5 py-4 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-1.5">
                    <div>
                      <p className="text-[11px] font-semibold text-amber-300">Gedung Depo Arsip &amp; Fasilitas BMD</p>
                      <p className="text-xs sm:text-sm font-medium text-white">
                        Dinas Perpustakaan dan Kearsipan Kota Banjarmasin
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-200 whitespace-nowrap">Jl. K.S. Tubun RT.05 RW.01</p>
                  </div>
                </div>

                {/* Masuk ke Ruang Kerja Card Directly Below Depo Photo */}
                <div
                  id="akses-masuk"
                  ref={loginSectionRef}
                  className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-[#0B1F3A]">Masuk ke Ruang Kerja SIPAS</h2>
                      <p className="text-xs text-slate-500">
                        Pilih akun bidang atau ketik identitas login, khusus Administrator via Google.
                      </p>
                    </div>
                  </div>

                  {preparedNote && (
                    <div className="py-2 px-3 rounded-lg bg-blue-50/80 border border-blue-200 text-xs text-blue-950">
                      {preparedNote}
                    </div>
                  )}

                  {summaryError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
                      <p className="font-semibold">{summaryError}</p>
                      {onRetrySummary && (
                        <button
                          type="button"
                          onClick={onRetrySummary}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] rounded-md cursor-pointer"
                        >
                          Muat Ulang Daftar Akun
                        </button>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="login-user-select" className="block text-xs font-semibold text-slate-800 mb-1">
                          Pilih Akun / Bidang
                        </label>
                        <select
                          ref={accountSelectRef}
                          id="login-user-select"
                          value={selectedUserId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const nextAcc = accounts.find((a) => a.id === nextId);
                            setSelectedUserId(nextId);
                            setLoginIdentifier(
                              nextAcc ? (nextAcc.role === 'admin' ? BOOTSTRAP_ADMIN_EMAIL : nextAcc.username) : ''
                            );
                            setPassword('');
                            setLoginError('');
                            setPreparedNote('');
                          }}
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/15 focus:border-[#0B1F3A]"
                        >
                          <option value="">-- Pilih Akun atau Ketik Manual --</option>
                          <optgroup label="Pejabat Struktural &amp; Pengelola">
                            {pejabatAccounts.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.roleLabel} — {u.nama}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Pemohon Per Bidang (4 Unit Kerja)">
                            {bidangAccounts.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nama !== u.bidang ? `${u.bidang} — ${u.nama}` : u.bidang}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Administrator Sistem (Google Auth)">
                            {adminAccounts.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.roleLabel} — {u.nama}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="login-identifier-input"
                          className="block text-xs font-semibold text-slate-800 mb-1"
                        >
                          Identitas Login (Username / Email)
                        </label>
                        <input
                          id="login-identifier-input"
                          type="text"
                          value={loginIdentifier}
                          onChange={(e) => {
                            const val = e.target.value;
                            const norm = val.trim().toLowerCase();
                            const found = norm
                              ? accounts.find(
                                  (a) =>
                                    a.username.toLowerCase() === norm ||
                                    (a.email || '').toLowerCase() === norm ||
                                    a.id.toLowerCase() === norm
                                )
                              : undefined;
                            setLoginIdentifier(val);
                            setSelectedUserId(found ? found.id : '');
                            setLoginError('');
                            setPreparedNote('');
                          }}
                          placeholder="mis. pengurus.barang"
                          autoComplete="username"
                          className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/15 focus:border-[#0B1F3A]"
                        />
                      </div>
                    </div>

                    {selectedAccount && (
                      <div className="py-2 border-y border-slate-100 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-900">{selectedAccount.nama}</span>
                          <span className="mx-2 text-slate-300" aria-hidden="true">
                            &middot;
                          </span>
                          <span className="text-slate-600">{selectedAccount.roleLabel}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#0B1F3A]">{selectedAccount.username}</span>
                      </div>
                    )}

                    {isAdminSelected ? (
                      <div className="py-2 border-y border-blue-100 text-xs text-slate-700 space-y-0.5">
                        <p className="font-semibold text-[#0B1F3A]">Autentikasi Khusus Administrator</p>
                        <p>
                          Masuk menggunakan Akun Google terverifikasi (
                          <span className="font-mono font-semibold">{BOOTSTRAP_ADMIN_EMAIL}</span>).
                        </p>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="login-password-input" className="block text-xs font-semibold text-slate-800 mb-1">
                          Kata Sandi
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={passwordInputRef}
                            id="login-password-input"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              setLoginError('');
                            }}
                            placeholder={
                              selectedAccount
                                ? `Masukkan kata sandi ${selectedAccount.username}`
                                : loginIdentifier.trim()
                                  ? `Masukkan kata sandi untuk ${loginIdentifier.trim()}`
                                  : 'Masukkan kata sandi akun operasional'
                            }
                            autoComplete="current-password"
                            className="w-full pl-9 pr-10 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]/15 focus:border-[#0B1F3A]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    )}

                    {(loginError || authError) && (() => {
                      const rawErr = loginError || authError || '';
                      const isProviderDisabled = rawErr.includes('EMAIL_PASSWORD_DISABLED:');
                      const cleanErr = rawErr.replace('EMAIL_PASSWORD_DISABLED:', '').trim();
                      return (
                        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed space-y-2">
                          <p>{cleanErr}</p>
                          {isProviderDisabled && (
                            <a
                              href="https://console.firebase.google.com/project/gen-lang-client-0831384960/authentication/providers"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 text-[#0B1F3A] font-semibold rounded-md hover:bg-red-100/60 transition-colors"
                            >
                              <span>Buka Pengaturan Email/Password di Firebase Console</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      );
                    })()}

                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>
                        {loginLoading
                          ? isAdminSelected
                            ? 'Menghubungkan ke Google...'
                            : 'Memverifikasi Kata Sandi...'
                          : isAdminSelected
                            ? 'Masuk dengan Akun Google'
                            : 'Masuk ke Ruang Kerja'}
                      </span>
                    </button>
                  </form>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowCredentialsTable((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showCredentialsTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>
                        {showCredentialsTable ? 'Tutup Daftar Akun' : `Lihat Daftar Akun & Sandi (${accounts.length})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyCredentials()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCreds ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCreds ? 'Tersalin' : 'Salin Daftar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCredentials}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Simpan (.txt)</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Collapsible Accounts & Passwords Reference Table (Expands Cleanly Below Hero Grid) */}
            {showCredentialsTable && (
              <div id="daftar-peran" className="mt-8 bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-sm">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 text-xs">
                      <th className="py-3 px-5 font-semibold">Peran</th>
                      <th className="py-3 px-5 font-semibold">Nama Pejabat / Unit Bidang</th>
                      <th className="py-3 px-5 font-semibold">Username</th>
                      <th className="py-3 px-5 font-semibold">Kata Sandi / Akses</th>
                      <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">{acc.roleLabel}</td>
                        <td className="py-3 px-5 text-slate-800">
                          <div className="font-semibold">{acc.nama}</div>
                          <div className="text-xs text-slate-500">{acc.jabatan}</div>
                        </td>
                        <td className="py-3 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">{acc.username}</td>
                        <td className="py-3 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {acc.role === 'admin' ? (
                            <span className="font-sans font-semibold text-[#0B1F3A]">Masuk dengan Google</span>
                          ) : (
                            <span>{acc.demoPasswordHint || 'Dispersip#2026'}</span>
                          )}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => selectAccountFromTable(acc)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-[#0B1F3A] hover:text-white rounded-md transition-colors cursor-pointer"
                          >
                            <span>Siapkan</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Full-Width 4-Column Service Metrics Bar */}
            <div className="mt-12 bg-slate-50/70 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Standar Layanan</span>
                  <Clock className="w-4 h-4 text-[#0B1F3A]" />
                </div>
                <p className="text-xl font-bold text-[#0B1F3A] mt-2 tabular-nums">
                  {summary?.indikator.standarLayananLabel || 'Maks. 1 Hari Kerja'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Pengajuan hingga serah terima</p>
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Antrean Tindak Lanjut</span>
                  <FileCheck2 className="w-4 h-4 text-blue-700" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.antreanTindakLanjut ?? 0} Berkas
                </p>
                <p className="text-xs text-slate-500 mt-1">Menunggu verifikasi atau paraf</p>
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Melewati 1 Hari Kerja</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold text-amber-700 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.melewati1HariKerja ?? 0} Berkas
                </p>
                <p className="text-xs text-slate-500 mt-1">Melampaui standar layanan</p>
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Keterlambatan Kembali</span>
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                </div>
                <p className="text-2xl font-bold text-red-700 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.keterlambatanPengembalian ?? 0} Aset
                </p>
                <p className="text-xs text-slate-500 mt-1">Melewati jadwal pengembalian</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Minimalist Newly Submitted Requests List (Essential Data Only) */}
        <section id="pengajuan-baru" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">Pengajuan Baru Diajukan</h2>
              <p className="text-sm text-slate-600 mt-1">
                Ringkasan minimalis pengajuan masuk berisi nomor berkas, aset, bidang pemohon, dan waktu pengajuan.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setQueueTab('baru')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  queueTab === 'baru'
                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Baru Diajukan ({newlySubmittedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setQueueTab('semua')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  queueTab === 'semua'
                    ? 'bg-white text-[#0B1F3A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Antrean ({allActiveItems.length})
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingSummary ? (
              <div className="p-8 text-center text-sm text-slate-500">Memuat daftar pengajuan terbaru...</div>
            ) : displayedQueueItems.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <p className="text-sm text-slate-600">
                  {queueTab === 'baru'
                    ? 'Belum ada pengajuan baru dengan status "Diajukan" saat ini.'
                    : 'Belum ada antrean layanan aktif saat ini.'}
                </p>
                {queueTab === 'baru' && allActiveItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueueTab('semua')}
                    className="text-xs font-semibold text-[#0B1F3A] hover:underline underline-offset-4 cursor-pointer"
                  >
                    Lihat {allActiveItems.length} antrean aktif lainnya &rarr;
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {displayedQueueItems.map((item) => {
                  const essentialDate = item.waktuMulai
                    ? formatTanggalSingkat(item.waktuMulai)
                    : item.createdAt
                      ? formatTanggalSingkat(item.createdAt)
                      : item.durasiLabel;

                  return (
                    <div
                      key={item.requestId}
                      className="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums">
                            {item.nomorPermohonan}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            &middot;
                          </span>
                          <span className="text-sm font-semibold text-slate-900">{item.namaAset}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
                          <span className="text-slate-600 font-medium">{item.bidangPemohon}</span>
                          {queueTab === 'semua' && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                &middot;
                              </span>
                              <span className="text-[#0B1F3A] font-medium">{item.status}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-5 shrink-0">
                        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">{essentialDate}</span>
                        <button
                          type="button"
                          onClick={() =>
                            handlePrepareAccount(item.targetAccountId, item.targetRoleLabel, item.bidangPemohon)
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                        >
                          <span>Proses</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 3. Public BMD Facilities Showcase */}
        <section id="fasilitas-bmd" className="bg-white border-y border-slate-200/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">Etalase Fasilitas &amp; Aset BMD</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Ringkasan sarana prasarana kantor yang dapat diajukan peminjamannya oleh unit kerja internal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
                {(['Semua', 'Ruang & Gedung', 'Kendaraan', 'Perangkat & Audio'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setAssetFilter(tab);
                      setShowAllAssets(false);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      assetFilter === tab ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleFacilities.map((asset) => {
                const isInUse = borrowedAssetNames.has(asset.nama.toLowerCase());
                return (
                  <div
                    key={asset.nibar}
                    className="bg-[#F8FAFC]/60 border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-500">{asset.kategori}</span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-xs">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${isInUse ? 'bg-amber-500' : 'bg-emerald-600'}`}
                            aria-hidden="true"
                          />
                          <span className={isInUse ? 'text-amber-700' : 'text-emerald-700'}>
                            {isInUse ? 'Sedang Dipinjam' : 'Siap Diajukan'}
                          </span>
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-[#0B1F3A] mt-2.5 leading-snug">{asset.nama}</h3>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{asset.spesifikasi}</p>
                    </div>

                    <div className="pt-3.5 border-t border-slate-200/80 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-600 truncate tabular-nums">
                        <strong className="text-slate-900">{asset.jumlahTotal} unit</strong> &middot;{' '}
                        {asset.lokasiPenyimpanan}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePrepareAccount('usr_pemohon_layanan', 'Pemohon Bidang')}
                        className="inline-flex items-center gap-1 font-semibold text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Ajukan</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredFacilities.length > 6 && (
              <div className="mt-6 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllAssets((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                >
                  {showAllAssets ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>
                    {showAllAssets
                      ? 'Tampilkan Lebih Ringkas'
                      : `Lihat Seluruh ${filteredFacilities.length} Fasilitas BMD`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 4. Official 4-Stage Workflow */}
        <section id="alur-resmi" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">Alur Resmi Peminjaman Aset</h2>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Satu nomor permohonan menghubungkan seluruh tahapan formulir hingga pengembalian aset dengan jejak audit
              permanen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-white">
            {ALUR_RESMI_TAHAPAN.map((tahap, idx) => (
              <div key={tahap.nomor} className="p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{tahap.nomor}.</span>
                    <span>{tahap.formulir}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 mt-3">{tahap.judul}</h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{tahap.ringkasan}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 truncate">{tahap.pelaku}</span>
                  <button
                    type="button"
                    onClick={() => onOpenBlankForms((idx + 1) as 1 | 2 | 3 | 4)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Blangko</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Official Service Hours & Assistance Information */}
        <section id="info-layanan" className="bg-white border-t border-slate-200/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">Informasi Layanan &amp; Ketentuan BMD</h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Pedoman jam pelayanan, dasar tata kelola peminjaman aset, dan pusat layanan Subbagian Umum &amp;
              Kepegawaian.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-200 rounded-xl overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-white">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Jam Pelayanan Resmi</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600 leading-relaxed tabular-nums">
                <p>
                  <strong className="text-slate-900">Senin &ndash; Kamis:</strong> 08.00 &ndash; 16.00 WITA
                </p>
                <p>
                  <strong className="text-slate-900">Jumat:</strong> 08.00 &ndash; 11.30 WITA
                </p>
                <p className="pt-1 text-slate-500">
                  Target verifikasi hingga penerbitan izin maksimal 1 hari kerja sejak berkas lengkap diterima.
                </p>
              </div>
            </div>

            <div className="p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Ketentuan Peminjaman Aset</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                <li>1. Pengajuan wajib melalui Formulir 1 oleh pejabat atau staf unit kerja terkait.</li>
                <li>2. Serah terima barang dilakukan setelah Surat Izin ber-TTE Kepala Dinas terbit.</li>
                <li>3. Peminjam bertanggung jawab penuh atas keutuhan dan ketepatan waktu pengembalian.</li>
              </ul>
            </div>

            <div className="p-6 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F3A]">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>Pengelola &amp; Bantuan Teknis</span>
                </div>
                <div className="text-xs text-slate-600 leading-relaxed space-y-1">
                  <p className="font-semibold text-slate-900">Subbagian Umum &amp; Kepegawaian (Pengurus Barang)</p>
                  <p>Gedung Depo Arsip DISPERSIP, Jl. K.S. Tubun RT.05 RW.01 Banjarmasin 70241.</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenBlankForms(1)}
                  className="font-semibold text-[#0B1F3A] hover:underline underline-offset-4 cursor-pointer"
                >
                  Cetak Blangko 1&ndash;4
                </button>
                <button
                  type="button"
                  onClick={onOpenVerifyTte}
                  className="font-semibold text-[#0B1F3A] hover:underline underline-offset-4 cursor-pointer"
                >
                  Verifikasi Surat Izin
                </button>
              </div>
            </div>
          </div>
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="bg-[#0B1F3A] text-slate-200 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-3.5">
            <BanjarmasinCrestSvg className="w-10 h-11 shrink-0" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-sm text-white">
                Pemerintah Kota Banjarmasin — Dinas Perpustakaan dan Kearsipan
              </p>
              <p className="text-slate-300">
                Jl. K.S. Tubun RT.05 RW.01 Banjarmasin 70241 &middot; Provinsi Kalimantan Selatan
              </p>
              <p className="text-slate-400">
                SIPAS DISPERSIP &middot; Tata Kelola Peminjaman Aset Barang Milik Daerah
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Standar Layanan 1 Hari Kerja</span>
            </span>
            <button
              type="button"
              onClick={onOpenVerifyTte}
              className="text-white hover:text-amber-300 underline underline-offset-4 cursor-pointer"
            >
              Verifikasi Keaslian TTE
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
