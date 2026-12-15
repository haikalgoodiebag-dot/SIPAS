import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Lock,
  LogIn,
  Printer,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ALUR_RESMI_TAHAPAN, BOOTSTRAP_ADMIN_EMAIL, OFFICIAL_ROLE_DIRECTORY } from '../constants/officialData';
import type { PublicPortalSummary, PublicUserOption } from '../types';
import { LiveDateTimeTicker } from './LiveDateTimeTicker';
import { BanjarmasinCrestSvg } from './OfficialCrest';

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

  const loginPanelRef = useRef<HTMLDivElement | null>(null);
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

  const handlePrepareAccount = (accountId: string, label?: string, fallbackBidang?: string) => {
    const matched =
      accounts.find((a) => a.id === accountId) ||
      accounts.find((a) => a.bidang === label || a.bidang === fallbackBidang || a.roleLabel === label);
    setSelectedUserId(matched ? matched.id : '');
    setLoginIdentifier(matched ? (matched.role === 'admin' ? BOOTSTRAP_ADMIN_EMAIL : matched.username) : '');
    setPassword('');
    setLoginError('');
    if (matched?.role === 'admin') {
      setPreparedNote(`Akun Administrator dipilih. Klik tombol "Masuk dengan Akun Google" untuk melanjutkan.`);
    } else if (label || matched) {
      const displayLabel = matched ? `${matched.roleLabel} (${matched.username})` : label;
      setPreparedNote(`Akun "${displayLabel}" telah dipilih. Masukkan kata sandi untuk masuk.`);
    }
    loginPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (matched && matched.role !== 'admin') {
        passwordInputRef.current?.focus();
      } else {
        accountSelectRef.current?.focus();
      }
    }, 280);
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
    loginPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      if (acc.role !== 'admin') {
        passwordInputRef.current?.focus();
      }
    }, 280);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Single row, 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            className="text-lg font-bold tracking-tight text-[#0F294A] whitespace-nowrap shrink-0"
          >
            SIPAS DISPERSIP
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#beranda" className="hover:text-[#0F294A] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Beranda
            </a>
            <a href="#papan-layanan" className="hover:text-[#0F294A] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Papan Layanan
            </a>
            <a href="#alur-resmi" className="hover:text-[#0F294A] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Alur Resmi
            </a>
            <a href="#daftar-peran" className="hover:text-[#0F294A] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Daftar Akun &amp; Sandi
            </a>
            <button
              type="button"
              onClick={onOpenVerifyTte}
              className="hover:text-[#0F294A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Verifikasi TTE
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => loginPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk Sistem
            </button>
          </div>
        </div>
      </header>

      <LiveDateTimeTicker />

      {/* External Database Status Banner */}
      {summary && summary.demoMode ? (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <strong>Mode Demo, data tidak tersimpan permanen</strong> — Sistem belum terhubung ke database eksternal.
              </span>
            </div>
            <span className="text-amber-800">
              Data transaksi dikelola pada server aktif dan tidak disimpan hanya di Local Storage browser.
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
            <div className="flex items-center gap-2 font-medium">
              <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                <strong>Terhubung ke Database Cloud (Firebase Firestore)</strong> — Seluruh data permohonan, log audit,
                dan arsip TTE tersimpan permanen.
              </span>
            </div>
            <span className="text-emerald-800">
              Bidang &amp; Pejabat masuk dengan Kata Sandi &middot; Khusus Administrator via Akun Google.
            </span>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero Split: Introduction + Depo Arsip Photo alongside Account Login Panel */}
        <section id="beranda" className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left Column: Title, Intro, Depo Arsip Building Photo */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                    <BanjarmasinCrestSvg className="w-8 h-9 shrink-0" />
                    <span>Pemerintah Kota Banjarmasin &middot; Dinas Perpustakaan dan Kearsipan</span>
                  </div>
                  <h1
                    className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0F294A] leading-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    Sistem Peminjaman Aset Dinas Perpustakaan dan Kearsipan Kota Banjarmasin
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                    Menggantikan peminjaman fasilitas kantor secara verbal menjadi alur digital resmi terpadu 4 formulir.
                    Menjamin pelacakan aset Barang Milik Daerah secara menyeluruh, kepastian jadwal, dan akuntabilitas
                    pertanggungjawaban apabila terjadi keterlambatan, kerusakan, atau kehilangan.
                  </p>
                </div>

                {/* Depo Arsip Photo Container */}
                <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100 flex-1 flex flex-col">
                  <div className="relative flex-1 min-h-[220px] sm:min-h-[260px]">
                    {!imgFailed ? (
                      <img
                        src={DEPO_ARSIP_PHOTO}
                        alt="Gedung Depo Arsip Dinas Perpustakaan dan Kearsipan Kota Banjarmasin"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-cover object-center min-h-[220px]"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[220px] bg-gradient-to-br from-[#0F294A] to-slate-800 flex flex-col items-center justify-center p-6 text-white text-center">
                        <Building2 className="w-12 h-12 text-amber-400 mb-3" />
                        <p className="font-semibold text-base">Gedung Depo Arsip DISPERSIP Kota Banjarmasin</p>
                        <p className="text-xs text-slate-300 mt-1">Jl. K.S. Tubun RT.05 RW.01 Banjarmasin 70241</p>
                      </div>
                    )}
                  </div>
                  <div className="bg-[#0F294A] px-4 py-3 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <p className="text-xs font-semibold tracking-wide text-amber-300">
                      Gedung Depo Arsip &amp; Fasilitas BMD
                    </p>
                    <p className="text-xs text-slate-200">
                      Dinas Perpustakaan dan Kearsipan Kota Banjarmasin &middot; Jl. K.S. Tubun RT.05 RW.01
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Column: Login Panel (Password for Bidang/Pejabat, Google ONLY for Administrator) */}
              <div ref={loginPanelRef} className="lg:col-span-5 flex flex-col">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 sm:p-7 flex-1 flex flex-col justify-between">
                  <div className="space-y-5">
                    <div className="border-b border-slate-200 pb-4">
                      <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#0F294A]" />
                        <span>Panel Masuk Akun SIPAS</span>
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Pilih akun unit bidang atau pejabat struktural lalu masukkan kata sandi. Khusus Administrator
                        menggunakan tombol masuk dengan Akun Google.
                      </p>
                    </div>

                    {preparedNote && (
                      <div className="p-3 rounded-md bg-blue-50 border border-blue-200 text-xs text-blue-900">
                        {preparedNote}
                      </div>
                    )}

                    {summaryError && (
                      <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
                        <p className="font-semibold">{summaryError}</p>
                        {onRetrySummary && (
                          <button
                            type="button"
                            onClick={onRetrySummary}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded cursor-pointer"
                          >
                            Muat Ulang Daftar Akun
                          </button>
                        )}
                      </div>
                    )}

                    <form onSubmit={handleLoginSubmit} className="space-y-4">
                      <div>
                        <label htmlFor="login-user-select" className="block text-xs font-semibold text-slate-800 mb-1.5">
                          Pilih Akun Pengguna / Bidang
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
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
                        >
                          <option value="">-- Pilih Akun Pengguna atau Ketik Manual di Bawah --</option>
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
                        <label htmlFor="login-identifier-input" className="block text-xs font-semibold text-slate-800 mb-1.5">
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
                          placeholder="Ketik atau ubah username / email (mis. pengurus.barang)"
                          autoComplete="username"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
                        />
                      </div>

                      {selectedAccount && (
                        <div className="p-3.5 rounded-md bg-white border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Akun Dipilih:</span>
                            <span className="font-mono text-[11px] font-semibold text-[#0F294A]">
                              {selectedAccount.username}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-900">{selectedAccount.nama}</p>
                          <p className="text-slate-600">
                            {selectedAccount.roleLabel} &middot; {selectedAccount.bidang}
                          </p>
                          {selectedAccount.nip && selectedAccount.nip !== '-' && (
                            <p className="font-mono text-[11px] text-slate-500">NIP {selectedAccount.nip}</p>
                          )}
                        </div>
                      )}

                      {isAdminSelected ? (
                        <div className="p-3.5 rounded-md bg-blue-50/70 border border-blue-200 text-xs text-slate-700 space-y-1">
                          <p className="font-semibold text-[#0F294A]">Autentikasi Khusus Administrator</p>
                          <p>
                            Administrator masuk secara eksklusif menggunakan Akun Google terverifikasi (
                            <span className="font-mono font-semibold">{BOOTSTRAP_ADMIN_EMAIL}</span>).
                          </p>
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="login-password-input" className="block text-xs font-semibold text-slate-800 mb-1.5">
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
                              className="w-full pl-9 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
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
                          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed space-y-2">
                            <p>{cleanErr}</p>
                            {isProviderDisabled && (
                              <a
                                href="https://console.firebase.google.com/project/gen-lang-client-0831384960/authentication/providers"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 text-[#0F294A] font-semibold rounded hover:bg-red-100/60 transition-colors"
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
                        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
                  </div>

                  <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">Verifikasi Surat Izin Resmi</p>
                        <p className="text-[11px] text-slate-600">
                          Cek keaslian TTE Kepala Dinas via Kode, SHA-256, atau QR Code tanpa login.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={onOpenVerifyTte}
                        className="w-full py-2.5 px-3 text-xs font-semibold text-[#0F294A] bg-white border border-[#0F294A]/30 hover:bg-slate-100 rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>Verifikasi TTE</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBlankForms(1)}
                        className="w-full py-2.5 px-3 text-xs font-semibold text-[#0F294A] bg-white border border-[#0F294A]/30 hover:bg-slate-100 rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-4 h-4 shrink-0" />
                        <span>Cetak Blangko (1–4)</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Column Service Indicator Strip */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Standar Waktu Layanan</span>
                  <Clock className="w-4 h-4 text-[#0F294A]" />
                </div>
                <p className="text-xl font-bold text-[#0F294A] mt-2 tabular-nums">
                  {summary?.indikator.standarLayananLabel || 'Maks. 1 Hari Kerja'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Sejak pengajuan hingga serah terima aset</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Antrean Tindak Lanjut</span>
                  <FileCheck2 className="w-4 h-4 text-blue-700" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.antreanTindakLanjut ?? 0} Berkas
                </p>
                <p className="text-xs text-slate-500 mt-1">Menunggu verifikasi, paraf, atau serah terima</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Melewati 1 Hari Kerja</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-bold text-amber-700 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.melewati1HariKerja ?? 0} Berkas
                </p>
                <p className="text-xs text-slate-500 mt-1">Melampaui standar layanan 1 hari kerja</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Keterlambatan Pengembalian</span>
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                </div>
                <p className="text-2xl font-bold text-red-700 mt-2 tabular-nums">
                  {loadingSummary ? '—' : summary?.indikator.keterlambatanPengembalian ?? 0} Aset
                </p>
                <p className="text-xs text-slate-500 mt-1">Melewati batas jadwal kembali yang disetujui</p>
              </div>
            </div>
          </div>
        </section>

        {/* Papan Notifikasi & Pengingat Layanan Aktif (Bebas Data Pribadi Pegawai) */}
        <section id="papan-layanan" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="text-xl font-bold text-[#0F294A]">Papan Notifikasi &amp; Pengingat Layanan Aktif</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Pemantauan antrean layanan secara transparan dan bebas data pribadi pegawai. Gunakan tombol siapkan akun
                untuk menindaklanjuti berkas terkait.
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {summary?.pengingatAktif.length || 0} layanan aktif dipantau
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {loadingSummary ? (
              <div className="p-8 text-center text-sm text-slate-500">Memuat papan pengingat layanan...</div>
            ) : !summary || summary.pengingatAktif.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                Belum ada antrean layanan aktif saat ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {summary.pengingatAktif.map((item) => (
                  <div
                    key={item.requestId}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className="font-mono font-bold text-[#0F294A] tabular-nums">
                          {item.nomorPermohonan}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          /
                        </span>
                        <span className="font-medium text-slate-700">{item.bidangPemohon}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          &middot;
                        </span>
                        <span className="text-slate-600 tabular-nums">Durasi proses: {item.durasiLabel}</span>
                      </div>

                      <p className="text-sm font-semibold text-slate-900">{item.namaAset}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{item.tahapSaatIni}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          &middot;
                        </span>
                        <span>{item.ringkasanTindakLanjut}</span>
                      </div>

                      {(item.melewati1HariKerja || item.terlambatPengembalian) && (
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold">
                          {item.melewati1HariKerja && (
                            <span className="inline-flex items-center gap-1 text-amber-800">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Peringatan: Melewati standar 1 hari kerja</span>
                            </span>
                          )}
                          {item.terlambatPengembalian && (
                            <span className="inline-flex items-center gap-1 text-red-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Terlambat Pengembalian</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                      <div className="text-left lg:text-right">
                        <p className="text-[11px] text-slate-500">Penanggung Jawab Tahap Ini</p>
                        <p className="text-xs font-semibold text-slate-800">{item.targetRoleLabel}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrepareAccount(item.targetAccountId, item.targetRoleLabel, item.bidangPemohon)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-[#0F294A] hover:text-white border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Siapkan Akun Terkait</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Ringkasan 4 Tahap Alur Resmi */}
        <section id="alur-resmi" className="bg-white border-y border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#0F294A]">Ringkasan 4 Tahap Alur Resmi Peminjaman Aset</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Satu nomor permohonan otomatis menghubungkan seluruh dokumen mulai dari pengajuan hingga pengembalian
                beserta jejak audit permanen.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {ALUR_RESMI_TAHAPAN.map((tahap, idx) => (
                <div key={tahap.nomor} className="bg-slate-50 border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                      <span className="font-mono text-[#0F294A]">Tahap {tahap.nomor}</span>
                      <span>{tahap.formulir}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-2">{tahap.judul}</h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{tahap.ringkasan}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#0F294A] truncate">{tahap.pelaku}</span>
                    <button
                      type="button"
                      onClick={() => onOpenBlankForms((idx + 1) as 1 | 2 | 3 | 4)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-[#0F294A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Cetak Blangko</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Daftar Akun Per Bidang & Pejabat Struktural */}
        <section id="daftar-peran" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-[#0F294A]">Daftar Akun Per Bidang &amp; Pejabat Struktural</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Tersedia 4 akun pemohon per bidang dan 4 akun pejabat struktural dengan kata sandi masing-masing, serta 1
              akun Administrator menggunakan Masuk dengan Google.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                  <th className="py-3 px-4 font-semibold">Peran</th>
                  <th className="py-3 px-4 font-semibold">Nama Pejabat / Unit Bidang</th>
                  <th className="py-3 px-4 font-semibold">Username</th>
                  <th className="py-3 px-4 font-semibold">Kata Sandi Awal / Akses</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{acc.roleLabel}</td>
                    <td className="py-3 px-4 text-slate-800">
                      <div className="font-semibold">{acc.nama}</div>
                      <div className="text-xs text-slate-500">{acc.jabatan}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">{acc.username}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {acc.role === 'admin' ? (
                        <span className="font-sans font-semibold text-[#0F294A]">Masuk dengan Google (Admin)</span>
                      ) : (
                        <span>{acc.demoPasswordHint || 'Dispersip#2026'}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => selectAccountFromTable(acc)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-[#0F294A] hover:text-white rounded transition-colors cursor-pointer"
                      >
                        <span>Pilih Akun</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Official Government Footer */}
      <footer className="bg-[#0F294A] text-slate-200 border-t border-slate-800">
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

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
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
