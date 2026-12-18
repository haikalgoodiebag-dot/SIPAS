import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileText,
  History,
  LogOut,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { BIDANG_OPTIONS, formatTanggalIndonesia, formatTanggalSingkat } from '../constants/officialData';
import {
  deleteLoanRequest,
  fetchActivityLogsForRequest,
  fetchAssetExcelSchema,
  fetchAssets,
  fetchNotificationsForUser,
  fetchRequestsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/firestoreService';
import { seedInitialSipasData, seedSampleAssetsOnly } from '../services/seedData';
import type {
  ActivityLogEntry,
  AppNotification,
  AssetExcelSchemaConfig,
  AssetItem,
  AuthUser,
  LoanRequest,
  RequestStatus,
  UserRole,
} from '../types';
import { Formulir1View } from './Formulir1View';
import { Formulir2View } from './Formulir2View';
import { Formulir3View } from './Formulir3View';
import { Formulir4View } from './Formulir4View';
import { LiveDateTimeTicker } from './LiveDateTimeTicker';
import { AdminPanelView, AssetsCatalogView, ReportsView } from './ReportsAndAdminView';
import { RequestsRunningTicker } from './RequestsRunningTicker';
import { downloadFormPdf } from '../utils/pdfForms';

interface WorkspaceDashboardProps {
  user: AuthUser;
  demoMode: boolean;
  onLogout: () => void;
  onOpenVerifyTte: (code?: string) => void;
  onOpenBlankForms: (formNum?: 1 | 2 | 3 | 4) => void;
  onSwitchSimulatedRole?: (role: UserRole, bidang?: string) => void;
  onCurrentUserUpdated?: () => void | Promise<void>;
}

type MainSection = 'requests' | 'assets' | 'reports' | 'admin';
type FormTab = 'f1' | 'f2' | 'f3' | 'f4' | 'log';

function getCompactStatusDisplay(status: RequestStatus): {
  label: string;
  detail: string;
  dotClass: string;
  textClass: string;
} {
  switch (status) {
    case 'Diajukan':
      return {
        label: 'Baru Diajukan',
        detail: 'Menunggu verifikasi F2A',
        dotClass: 'bg-blue-600',
        textClass: 'text-[#0B1F3A]',
      };
    case 'Dikembalikan untuk Dilengkapi':
      return {
        label: 'Perlu Dilengkapi',
        detail: 'Dikembalikan ke pemohon',
        dotClass: 'bg-amber-500',
        textClass: 'text-amber-800',
      };
    case 'Terverifikasi (Menunggu Persetujuan Kasubbag)':
      return {
        label: 'Menunggu Kasubbag',
        detail: 'Persetujuan Formulir 2B',
        dotClass: 'bg-indigo-600',
        textClass: 'text-indigo-900',
      };
    case 'Disetujui (Proses Paraf & Pengesahan Surat Izin)':
      return {
        label: 'Proses Paraf & TTE',
        detail: 'Pengesahan Formulir 3',
        dotClass: 'bg-sky-600',
        textClass: 'text-sky-900',
      };
    case 'Surat Izin Terbit (Siap Serah Terima)':
      return {
        label: 'Siap Serah Terima',
        detail: 'Surat Izin telah terbit',
        dotClass: 'bg-emerald-600',
        textClass: 'text-emerald-800',
      };
    case 'Sedang Dipinjam':
      return {
        label: 'Sedang Dipinjam',
        detail: 'Aktif di unit peminjam',
        dotClass: 'bg-blue-700',
        textClass: 'text-blue-900',
      };
    case 'Menunggu Konfirmasi Pengembalian':
      return {
        label: 'Konfirmasi Kembali',
        detail: 'Verifikasi Pengurus Barang',
        dotClass: 'bg-amber-600',
        textClass: 'text-amber-900',
      };
    case 'Selesai / Dikembalikan':
      return {
        label: 'Selesai',
        detail: 'Aset telah dikembalikan',
        dotClass: 'bg-emerald-700',
        textClass: 'text-emerald-900',
      };
    case 'Ditolak':
      return {
        label: 'Ditolak',
        detail: 'Tidak disetujui pimpinan',
        dotClass: 'bg-red-600',
        textClass: 'text-red-800',
      };
    case 'Tidak Dapat Diproses':
      return {
        label: 'Tidak Diproses',
        detail: 'Ditutup pada verifikasi awal',
        dotClass: 'bg-slate-400',
        textClass: 'text-slate-600',
      };
  }
}

export const WorkspaceDashboard: React.FC<WorkspaceDashboardProps> = ({
  user,
  demoMode,
  onLogout,
  onOpenVerifyTte,
  onOpenBlankForms,
  onSwitchSimulatedRole,
  onCurrentUserUpdated,
}) => {
  const [section, setSection] = useState<MainSection>('requests');
  const [requests, setRequests] = useState<LoanRequest[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [excelSchema, setExcelSchema] = useState<AssetExcelSchemaConfig | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [logsByRequest, setLogsByRequest] = useState<Record<string, ActivityLogEntry[]>>({});
  const [loading, setLoading] = useState(true);
  const [seedingInitial, setSeedingInitial] = useState(false);
  const [error, setError] = useState('');

  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Detail & Form state
  const [creatingNew, setCreatingNew] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FormTab>('f1');
  const [justSubmittedRequest, setJustSubmittedRequest] = useState<LoanRequest | null>(null);

  // Notification Bell Popover
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  // Delete request confirmation modal (Khusus Pengurus Barang, Kasubbag Umpeg, dan Administrator)
  const [deleteTarget, setDeleteTarget] = useState<LoanRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const isActualAdmin = (user.trueRole || user.role) === 'admin';
  const canViewRequestsQueue = [
    'pengurus_barang',
    'kasubbag_umpeg',
    'sekretaris',
    'kepala_dinas',
    'admin',
  ].includes(user.role);
  const canDeleteRequest = user.role === 'pengurus_barang' || user.role === 'kasubbag_umpeg' || isActualAdmin;

  const fetchAllWorkspaceData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqList, assetList, notifList, schemaCfg] = await Promise.all([
        fetchRequestsForUser(user),
        fetchAssets(),
        fetchNotificationsForUser(user),
        fetchAssetExcelSchema(),
      ]);
      setRequests(reqList);
      setAssets(assetList);
      setNotifications(notifList);
      setExcelSchema(schemaCfg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data ruang kerja.');
    } finally {
      setLoading(false);
    }
  }, [user.id, user.role, user.bidang, user.trueRole]);

  useEffect(() => {
    void fetchAllWorkspaceData();
  }, [fetchAllWorkspaceData]);

  const loadLogsForRequest = useCallback(async (requestId: string) => {
    try {
      const entries = await fetchActivityLogsForRequest(requestId);
      setLogsByRequest((prev) => ({ ...prev, [requestId]: entries }));
    } catch {
      // ignore non-fatal log error
    }
  }, []);

  useEffect(() => {
    if (selectedRequestId) {
      void loadLogsForRequest(selectedRequestId);
    }
  }, [selectedRequestId, loadLogsForRequest]);

  const baseSelectedRequest = requests.find((r) => r.id === selectedRequestId) || null;
  const selectedRequest: LoanRequest | null = baseSelectedRequest
    ? {
        ...baseSelectedRequest,
        activityLog: logsByRequest[baseSelectedRequest.id] || baseSelectedRequest.activityLog,
      }
    : null;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleNotifications = notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const openRequestInContext = (req: LoanRequest) => {
    setCreatingNew(false);
    setSection('requests');
    setSelectedRequestId(req.id);
    if (req.status === 'Diajukan' || req.status === 'Dikembalikan untuk Dilengkapi') {
      setActiveTab(user.role === 'pengurus_barang' && req.status === 'Diajukan' ? 'f2' : 'f1');
    } else if (req.status === 'Terverifikasi (Menunggu Persetujuan Kasubbag)') {
      setActiveTab('f2');
    } else if (req.status === 'Disetujui (Proses Paraf & Pengesahan Surat Izin)') {
      setActiveTab('f3');
    } else if (
      req.status === 'Surat Izin Terbit (Siap Serah Terima)' ||
      req.status === 'Sedang Dipinjam' ||
      req.status === 'Menunggu Konfirmasi Pengembalian' ||
      req.status === 'Selesai / Dikembalikan'
    ) {
      setActiveTab(req.status === 'Surat Izin Terbit (Siap Serah Terima)' && user.role !== 'pengurus_barang' ? 'f3' : 'f4');
    } else {
      setActiveTab('f2');
    }
  };

  const handleClickNotification = async (notif: AppNotification) => {
    setNotifOpen(false);
    if (!notif.read) {
      try {
        await markNotificationRead(notif.id);
        setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
      } catch {
        // Ignore non-fatal read mark failure
      }
    }
    const targetReq = requests.find((r) => r.id === notif.requestId);
    if (targetReq) {
      openRequestInContext(targetReq);
    } else {
      await fetchAllWorkspaceData();
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(notifications);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  };

  const handleRequestUpdated = async (updated: LoanRequest) => {
    const wasCreatingNew = creatingNew || (!canViewRequestsQueue && !selectedRequestId);
    setCreatingNew(false);
    if (!canViewRequestsQueue && wasCreatingNew) {
      setSelectedRequestId(null);
      setJustSubmittedRequest(updated);
    } else {
      setJustSubmittedRequest(null);
      setSelectedRequestId(updated.id);
      await loadLogsForRequest(updated.id);
    }
    await fetchAllWorkspaceData();
  };

  const handleConfirmDeleteRequest = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const deletedNomor = deleteTarget.nomorPermohonan;
      await deleteLoanRequest(user, deleteTarget.id);
      if (selectedRequestId === deleteTarget.id) {
        setSelectedRequestId(null);
      }
      setActionNotice(`Permohonan ${deletedNomor} berhasil dihapus dari Firestore.`);
      setDeleteTarget(null);
      await fetchAllWorkspaceData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus berkas permohonan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSeedInitialData = async () => {
    setSeedingInitial(true);
    setError('');
    try {
      await seedInitialSipasData(user);
      setActionNotice('Data awal (10 Aset BMD, 4 contoh berkas, notifikasi, & TTE) berhasil dimuat ke Firestore.');
      await fetchAllWorkspaceData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data awal ke Firestore.');
    } finally {
      setSeedingInitial(false);
    }
  };

  const handleSeedSampleAssets = async () => {
    setSeedingInitial(true);
    setError('');
    try {
      const added = await seedSampleAssetsOnly(assets);
      setActionNotice(
        added > 0
          ? `${added} contoh aset BMD resmi berhasil dimuat ke Firestore untuk bahan percobaan.`
          : 'Seluruh 10 contoh aset BMD sudah tersedia di Firestore.'
      );
      await fetchAllWorkspaceData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat contoh data aset BMD ke Firestore.');
    } finally {
      setSeedingInitial(false);
    }
  };

  const slaBreaches = requests.filter(
    (r) =>
      r.sla?.melewati1HariKerja &&
      !r.handoverAt &&
      r.status !== 'Ditolak' &&
      r.status !== 'Tidak Dapat Diproses' &&
      r.status !== 'Selesai / Dikembalikan'
  );
  const overdueReturns = requests.filter(
    (r) =>
      r.sla?.terlambatPengembalian &&
      (r.status === 'Sedang Dipinjam' || r.status === 'Menunggu Konfirmasi Pengembalian')
  );

  const filteredRequests = requests.filter((r) => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${r.nomorPermohonan} ${r.ownerBidang} ${r.formulir1.identitas.nama} ${r.formulir1.barang.namaSpesifikasiBarang} ${r.formulir1.barang.nibarEbmd}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const newlySubmittedRequests = requests.filter((r) => r.status === 'Diajukan');
  const inProgressRequests = requests.filter(
    (r) =>
      r.status === 'Terverifikasi (Menunggu Persetujuan Kasubbag)' ||
      r.status === 'Disetujui (Proses Paraf & Pengesahan Surat Izin)' ||
      r.status === 'Surat Izin Terbit (Siap Serah Terima)' ||
      r.status === 'Dikembalikan untuk Dilengkapi'
  );
  const activeBorrowingRequests = requests.filter(
    (r) => r.status === 'Sedang Dipinjam' || r.status === 'Menunggu Konfirmasi Pengembalian'
  );
  const completedRequests = requests.filter((r) => r.status === 'Selesai / Dikembalikan');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Workspace Header */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSection('requests');
                setCreatingNew(false);
                setSelectedRequestId(null);
              }}
              className="inline-flex items-center shrink-0 rounded-lg overflow-hidden bg-[#0F2342] p-0.5 shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
              aria-label="SIPAS DISPERSIP — Permohonan Aset"
            >
              <img
                src="/assets/aistudio/sipas-dispersip-wordmark-dark-warna_0bfb0304.png"
                alt="SIPAS DISPERSIP — Sistem Peminjaman Aset Kota Banjarmasin"
                referrerPolicy="no-referrer"
                className="h-9 sm:h-10 w-auto object-contain rounded-md"
              />
            </button>
            <nav className="hidden md:flex items-center gap-5 text-xs sm:text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setSection('requests');
                  setCreatingNew(false);
                  setSelectedRequestId(null);
                  setJustSubmittedRequest(null);
                }}
                className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B1F3A] transition-colors ${
                  section === 'requests' ? 'text-[#0B1F3A] font-semibold underline underline-offset-4' : ''
                }`}
              >
                {canViewRequestsQueue ? 'Permohonan Aset' : 'Ajukan Peminjaman'}
              </button>
              <button
                type="button"
                onClick={() => setSection('assets')}
                className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B1F3A] transition-colors ${
                  section === 'assets' ? 'text-[#0B1F3A] font-semibold underline underline-offset-4' : ''
                }`}
              >
                Daftar Aset BMD ({assets.length})
              </button>
              {canViewRequestsQueue && (
                <button
                  type="button"
                  onClick={() => setSection('reports')}
                  className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B1F3A] transition-colors ${
                    section === 'reports' ? 'text-[#0B1F3A] font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  Rekap Laporan
                </button>
              )}
              {isActualAdmin && (
                <button
                  type="button"
                  onClick={() => setSection('admin')}
                  className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B1F3A] transition-colors ${
                    section === 'admin' ? 'text-[#0B1F3A] font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  Administrator
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenVerifyTte()}
                className="whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0B1F3A] transition-colors"
              >
                Verifikasi TTE
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Buka notifikasi layanan"
                className="relative p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F294A]">Notifikasi Layanan ({unreadCount} belum dibaca)</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F294A] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tandai Semua Dibaca</span>
                    </button>
                  </div>

                  <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-1 bg-white">
                    <button
                      type="button"
                      onClick={() => setNotifFilter('all')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        notifFilter === 'all' ? 'bg-[#0F294A] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Semua ({notifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifFilter('unread')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        notifFilter === 'unread' ? 'bg-[#0F294A] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Belum Dibaca ({unreadCount})
                    </button>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {visibleNotifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Tidak ada notifikasi pada filter ini.
                      </div>
                    ) : (
                      visibleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void handleClickNotification(n)}
                          className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors cursor-pointer block ${
                            n.read ? 'bg-white' : 'bg-blue-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-bold text-[#0F294A]">{n.nomorPermohonan}</span>
                            <span className="text-slate-400 tabular-nums">{formatTanggalSingkat(n.createdAt)}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 mt-1">{n.title}</p>
                          <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{n.message}</p>
                          <p className="text-[11px] font-semibold text-[#0F294A] mt-1">
                            {n.read ? 'Buka berkas terkait' : 'Belum dibaca · Klik untuk membuka berkas'}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-slate-900 truncate max-w-[190px]">{user.nama}</p>
              <p className="text-[11px] text-slate-500 truncate max-w-[190px]">{user.roleLabel}</p>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => {
              setSection('requests');
              setCreatingNew(false);
              setSelectedRequestId(null);
              setJustSubmittedRequest(null);
            }}
            className={`whitespace-nowrap shrink-0 ${section === 'requests' ? 'text-[#0F294A] font-bold' : ''}`}
          >
            {canViewRequestsQueue ? 'Permohonan' : 'Ajukan'}
          </button>
          <button
            type="button"
            onClick={() => setSection('assets')}
            className={`whitespace-nowrap shrink-0 ${section === 'assets' ? 'text-[#0F294A] font-bold' : ''}`}
          >
            Aset BMD ({assets.length})
          </button>
          {canViewRequestsQueue && (
            <button
              type="button"
              onClick={() => setSection('reports')}
              className={`whitespace-nowrap shrink-0 ${section === 'reports' ? 'text-[#0F294A] font-bold' : ''}`}
            >
              Rekap Laporan
            </button>
          )}
          {isActualAdmin && (
            <button
              type="button"
              onClick={() => setSection('admin')}
              className={`whitespace-nowrap shrink-0 ${section === 'admin' ? 'text-[#0F294A] font-bold' : ''}`}
            >
              Administrator
            </button>
          )}
          <button type="button" onClick={() => onOpenVerifyTte()} className="whitespace-nowrap shrink-0">
            Verifikasi TTE
          </button>
        </div>
      </header>

      <LiveDateTimeTicker />

      {canViewRequestsQueue && (
        <RequestsRunningTicker
          loading={loading}
          items={requests
            .filter(
              (r) =>
                r.status !== 'Selesai / Dikembalikan' &&
                r.status !== 'Ditolak' &&
                r.status !== 'Tidak Dapat Diproses'
            )
            .slice(0, 12)
            .map((r) => ({
              id: r.id,
              nomorPermohonan: r.nomorPermohonan,
              namaAset: r.formulir1.barang.namaSpesifikasiBarang,
              bidangPemohon: r.ownerBidang,
              status: r.status,
              tanggalLabel: formatTanggalSingkat(r.createdAt),
            }))}
          onSelectItem={(tickerItem) => {
            const target = requests.find((r) => r.id === tickerItem.id);
            if (target) {
              openRequestInContext(target);
            }
          }}
        />
      )}

      {/* Demo Mode Banner (only shown if explicitly in demo mode) */}
      {demoMode && (
        <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 text-xs flex items-center justify-between gap-2">
            <span>
              <strong>Mode Demo, data tidak tersimpan permanen</strong> — Belum terhubung ke database eksternal.
            </span>
            <span className="hidden sm:inline text-amber-800">{user.bidang}</span>
          </div>
        </div>
      )}

      {/* Administrator Role Simulation Switcher */}
      {isActualAdmin && onSwitchSimulatedRole && (
        <div className="no-print bg-slate-900 text-slate-100 border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Database className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-300">Simulasi Peran Administrator:</span>
              <span className="text-slate-300 hidden sm:inline">
                Uji penuh alur persetujuan 4 formulir langsung dari akun Admin.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={user.role}
                onChange={(e) => onSwitchSimulatedRole(e.target.value as UserRole, user.bidang)}
                aria-label="Pilih simulasi peran"
                className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 text-white rounded"
              >
                <option value="admin">Administrator Sistem</option>
                <option value="pemohon">Pemohon Bidang</option>
                <option value="pemohon_eksternal">Pemohon Luar Instansi (Umum)</option>
                <option value="pengurus_barang">Pengurus Barang (Hj. AMINAH, SE)</option>
                <option value="kasubbag_umpeg">Kasubbag Umum &amp; Kepegawaian (HJ. NINA DELWINA)</option>
                <option value="sekretaris">Sekretaris Dinas (Dra. Hj. Norhayati)</option>
                <option value="kepala_dinas">Kepala Dinas (WINDIASTI KARTIKA)</option>
              </select>
              {user.role === 'pemohon' && (
                <select
                  value={BIDANG_OPTIONS.includes(user.bidang) ? user.bidang : BIDANG_OPTIONS[0]}
                  onChange={(e) => onSwitchSimulatedRole('pemohon', e.target.value)}
                  aria-label="Pilih unit bidang simulasi"
                  className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 text-white rounded max-w-[260px]"
                >
                  {BIDANG_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Warning Banner */}
      {((canViewRequestsQueue && (slaBreaches.length > 0 || overdueReturns.length > 0)) || unreadCount > 0) && (
        <div className="no-print bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              {canViewRequestsQueue && slaBreaches.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{slaBreaches.length} permohonan melewati standar 1 hari kerja</span>
                </span>
              )}
              {canViewRequestsQueue && overdueReturns.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                  <Clock className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{overdueReturns.length} aset terlambat dikembalikan</span>
                </span>
              )}
              {unreadCount > 0 && (
                <span className="text-slate-700">
                  Anda memiliki <strong className="text-[#0F294A]">{unreadCount} notifikasi</strong> menunggu perhatian.
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                className="text-xs font-semibold text-[#0F294A] hover:underline cursor-pointer"
              >
                Lihat Notifikasi
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {!loading && canViewRequestsQueue && assets.length === 0 && (
          <div className="no-print mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="text-blue-950">
              <p className="font-bold">
                {isActualAdmin
                  ? 'Database Firestore Terhubung (Belum Ada Data Awal)'
                  : 'Inventaris Aset BMD di Firestore Masih Kosong'}
              </p>
              <p className="mt-0.5 text-blue-900">
                {isActualAdmin
                  ? 'Muat 10 jenis aset BMD resmi, 4 contoh permohonan, notifikasi, dan arsip TTE verifikasi ke Firestore.'
                  : 'Muat 10 contoh data aset BMD resmi (kendaraan, laptop, proyektor, aula, dll.) untuk bahan percobaan pengajuan.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={seedingInitial}
                onClick={() => void handleSeedSampleAssets()}
                className="px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-white hover:bg-slate-100 border border-blue-300 disabled:opacity-60 rounded-md whitespace-nowrap cursor-pointer"
              >
                {seedingInitial ? 'Memuat Aset...' : 'Muat 10 Contoh Aset BMD'}
              </button>
              {isActualAdmin && (
                <button
                  type="button"
                  disabled={seedingInitial}
                  onClick={() => void handleSeedInitialData()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md whitespace-nowrap cursor-pointer"
                >
                  {seedingInitial ? 'Memuat Data Awal...' : 'Muat Lengkap (+ Contoh Berkas)'}
                </button>
              )}
            </div>
          </div>
        )}

        {actionNotice && (
          <div className="no-print mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center justify-between gap-3">
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice('')}
              className="text-emerald-700 hover:text-emerald-950 p-0.5 cursor-pointer"
              aria-label="Tutup pemberitahuan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="no-print mb-4 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {error}
          </div>
        )}

        {section === 'assets' ? (
          <AssetsCatalogView
            user={user}
            assets={assets}
            excelSchema={excelSchema}
            onAssetsChanged={() => void fetchAllWorkspaceData()}
          />
        ) : section === 'reports' && canViewRequestsQueue ? (
          <ReportsView
            requests={requests}
            onSelectRequest={(r) => openRequestInContext(r)}
          />
        ) : section === 'admin' && isActualAdmin ? (
          <AdminPanelView
            user={user}
            assets={assets}
            excelSchema={excelSchema}
            onAssetsChanged={() => void fetchAllWorkspaceData()}
            onDemoReset={() => {
              setSelectedRequestId(null);
              void fetchAllWorkspaceData();
            }}
            onCurrentUserUpdated={onCurrentUserUpdated}
          />
        ) : creatingNew ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setCreatingNew(false)}
              className="no-print inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Daftar Permohonan</span>
            </button>
            <Formulir1View
              user={user}
              assets={assets}
              excelSchema={excelSchema}
              requests={requests}
              onSaved={(created) => void handleRequestUpdated(created)}
              onCancelCreate={() => setCreatingNew(false)}
              onSeedSampleAssets={handleSeedSampleAssets}
              seedingAssets={seedingInitial}
            />
          </div>
        ) : selectedRequest ? (
          <div className="space-y-5">
            {/* Dossier Header */}
            <div className="no-print bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedRequestId(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0F294A] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{canViewRequestsQueue ? 'Kembali ke Daftar Permohonan' : 'Kembali ke Form Pengajuan'}</span>
                </button>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-slate-500 tabular-nums">
                    Durasi Proses: <strong className="text-slate-900">{selectedRequest.sla?.durasiLabel}</strong>
                  </span>
                  {selectedRequest.sla?.melewati1HariKerja && (
                    <span className="text-amber-800 font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Melewati 1 Hari Kerja</span>
                    </span>
                  )}
                  {selectedRequest.sla?.terlambatPengembalian && (
                    <span className="text-red-700 font-semibold inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Pengembalian Terlambat</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-sm text-[#0F294A]">
                      {selectedRequest.nomorPermohonan}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{selectedRequest.ownerBidang}</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                    {selectedRequest.formulir1.barang.namaSpesifikasiBarang}
                  </h2>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:text-right">
                  <div>
                    <p className="text-[11px] text-slate-500">Status Berkas Saat Ini</p>
                    <p className="text-xs sm:text-sm font-bold text-[#0F294A]">{selectedRequest.status}</p>
                  </div>
                  {canDeleteRequest && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget(selectedRequest);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Berkas</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Forms & Log Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setActiveTab('f1')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'f1' ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formulir 1 (Permohonan)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('f2')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'f2' ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formulir 2 (Verifikasi 2A &amp; 2B)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('f3')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'f3' ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formulir 3 (Surat Izin &amp; TTE)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('f4')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'f4' ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Formulir 4 (Serah Terima &amp; Kembali)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('log')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
                    activeTab === 'log' ? 'bg-white text-[#0F294A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Log Permanen ({selectedRequest.activityLog.length})</span>
                </button>
              </div>
            </div>

            {/* Active Tab Body */}
            {activeTab === 'f1' && (
              <Formulir1View
                user={user}
                assets={assets}
                excelSchema={excelSchema}
                requests={requests}
                request={selectedRequest}
                onSaved={(updated) => void handleRequestUpdated(updated)}
                onSeedSampleAssets={handleSeedSampleAssets}
                seedingAssets={seedingInitial}
              />
            )}
            {activeTab === 'f2' && (
              <Formulir2View
                user={user}
                request={selectedRequest}
                onUpdated={(updated) => void handleRequestUpdated(updated)}
              />
            )}
            {activeTab === 'f3' && (
              <Formulir3View
                user={user}
                request={selectedRequest}
                onUpdated={(updated) => void handleRequestUpdated(updated)}
                onOpenVerifyTte={onOpenVerifyTte}
              />
            )}
            {activeTab === 'f4' && (
              <Formulir4View
                user={user}
                request={selectedRequest}
                onUpdated={(updated) => void handleRequestUpdated(updated)}
              />
            )}
            {activeTab === 'log' && (
              <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-4">
                <div className="border-b border-slate-200 pb-3">
                  <h3 className="text-sm font-bold text-[#0F294A]">
                    Jejak Audit &amp; Log Aktivitas Permanen (Tidak Dapat Dihapus)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Seluruh riwayat tindakan pada nomor permohonan {selectedRequest.nomorPermohonan} tersimpan permanen
                    di Firestore untuk akuntabilitas pengawasan Barang Milik Daerah.
                  </p>
                </div>

                <div className="divide-y divide-slate-200">
                  {selectedRequest.activityLog.length === 0 ? (
                    <p className="py-4 text-xs text-slate-500">Memuat riwayat log audit...</p>
                  ) : (
                    selectedRequest.activityLog.map((log) => (
                      <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{log.action}</p>
                          <p className="text-xs text-slate-700 mt-0.5">{log.detail}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Pelaku: {log.actorName} ({log.actorRoleLabel})
                          </p>
                        </div>
                        <div className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {formatTanggalIndonesia(log.timestamp)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        ) : !canViewRequestsQueue ? (
          /* Applicant Workspace (Internal Bidang & External): Submit Form Directly — Daftar Berkas Pengajuan Disembunyikan */
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3A]">
                  {user.role === 'pemohon_eksternal'
                    ? 'Permohonan Peminjaman Tempat / Aset (Luar Instansi)'
                    : `Ajukan Permohonan Aset — ${user.bidang}`}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  {user.role === 'pemohon_eksternal'
                    ? 'Isi Formulir 1 di bawah ini untuk mengajukan peminjaman tempat atau fasilitas kegiatan. Daftar pengajuan hanya dikelola oleh Verifikator dan Pengurus Barang.'
                    : 'Lengkapi Formulir 1 di bawah ini untuk mengajukan peminjaman fasilitas BMD. Tindak lanjut dan status penerbitan Surat Izin disampaikan melalui lonceng notifikasi.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenBlankForms(1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B1F3A] bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Blangko (1–4)</span>
              </button>
            </div>

            {justSubmittedRequest ? (
              <div className="bg-white border border-emerald-200 rounded-xl p-6 sm:p-8 space-y-5 shadow-xs">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-bold text-[#0B1F3A]">
                      Permohonan Berhasil Diajukan
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Berkas permohonan Anda dengan nomor{' '}
                      <strong className="font-mono text-[#0B1F3A]">{justSubmittedRequest.nomorPermohonan}</strong> untuk{' '}
                      <strong>{justSubmittedRequest.formulir1.barang.namaSpesifikasiBarang}</strong> telah diteruskan
                      ke Pengurus Barang &amp; Verifikator DISPERSIP.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => void downloadFormPdf(1, { request: justSubmittedRequest, blank: false })}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Bukti Formulir 1 (PDF)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = justSubmittedRequest;
                      setJustSubmittedRequest(null);
                      openRequestInContext(target);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Lihat Berkas Ini</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setJustSubmittedRequest(null)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajukan Permohonan Baru</span>
                  </button>
                </div>
              </div>
            ) : (
              <Formulir1View
                user={user}
                assets={assets}
                excelSchema={excelSchema}
                requests={requests}
                onSaved={(created) => void handleRequestUpdated(created)}
                onSeedSampleAssets={handleSeedSampleAssets}
                seedingAssets={seedingInitial}
              />
            )}
          </div>
        ) : (
          /* Requests List View (Khusus Verifikator & Pengurus Barang) */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1F3A]">
                  Pengelolaan Permohonan Peminjaman Aset
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Pantau, verifikasi, paraf, dan sahkan berkas permohonan peminjaman fasilitas kantor dari unit bidang maupun luar instansi.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenBlankForms(1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#0B1F3A] bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Blangko (1–4)</span>
                </button>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setCreatingNew(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B1F3A] hover:bg-[#14345E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajukan Permohonan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Clean 4-Column Interactive Summary Strip */}
            <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Diajukan' ? 'ALL' : 'Diajukan')}
                className={`p-4 sm:p-5 text-left transition-colors cursor-pointer ${
                  statusFilter === 'Diajukan' ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">Baru Diajukan</p>
                <p className="text-2xl font-bold text-[#0B1F3A] mt-1 tabular-nums">
                  {loading ? '—' : newlySubmittedRequests.length}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Menunggu verifikasi awal</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className="p-4 sm:p-5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-slate-500">Dalam Proses Verifikasi</p>
                <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {loading ? '—' : inProgressRequests.length}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Tahap persetujuan &amp; TTE</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Sedang Dipinjam' ? 'ALL' : 'Sedang Dipinjam')}
                className={`p-4 sm:p-5 text-left transition-colors cursor-pointer ${
                  statusFilter === 'Sedang Dipinjam' ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">Sedang Dipinjam</p>
                <p className="text-2xl font-bold text-blue-700 mt-1 tabular-nums">
                  {loading ? '—' : activeBorrowingRequests.length}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Aktif di unit peminjam</p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === 'Selesai / Dikembalikan' ? 'ALL' : 'Selesai / Dikembalikan')
                }
                className={`p-4 sm:p-5 text-left transition-colors cursor-pointer ${
                  statusFilter === 'Selesai / Dikembalikan' ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <p className="text-xs font-medium text-slate-500">Selesai / Kembali</p>
                <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                  {loading ? '—' : completedRequests.length}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Tuntas &amp; terdokumentasi</p>
              </button>
            </div>

            {/* Minimalist Newly Submitted Requests Strip (Essential Info Only) */}
            {!loading && newlySubmittedRequests.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-sm font-bold text-[#0B1F3A]">
                    Pengajuan Baru Diajukan ({newlySubmittedRequests.length})
                  </h2>
                  <span className="text-[11px] text-slate-500">Menunggu verifikasi awal</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {newlySubmittedRequests.slice(0, 6).map((r) => (
                    <div
                      key={`new_${r.id}`}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-xs sm:text-sm">
                        <span className="font-mono text-xs font-semibold text-[#0B1F3A] tabular-nums shrink-0">
                          {r.nomorPermohonan}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          &middot;
                        </span>
                        <span className="font-medium text-slate-900 truncate max-w-xs sm:max-w-md">
                          {r.formulir1.barang.namaSpesifikasiBarang}
                        </span>
                        <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                          &middot;
                        </span>
                        <span className="text-xs text-slate-600">
                          {r.ownerBidang}
                          {r.formulir1.eksternal?.isExternal ? ' (Luar Instansi)' : ''}
                        </span>
                      </div>
                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatTanggalSingkat(r.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openRequestInContext(r)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1F3A] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                        >
                          <span>Buka</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filter & Search Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nomor permohonan, nama aset, NIBAR, atau pemohon..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="ALL">Semua Status</option>
                <option value="Diajukan">Diajukan</option>
                <option value="Dikembalikan untuk Dilengkapi">Dikembalikan untuk Dilengkapi</option>
                <option value="Terverifikasi (Menunggu Persetujuan Kasubbag)">Menunggu Persetujuan Kasubbag</option>
                <option value="Disetujui (Proses Paraf & Pengesahan Surat Izin)">Proses Paraf &amp; Surat Izin</option>
                <option value="Surat Izin Terbit (Siap Serah Terima)">Surat Izin Terbit (Siap Serah Terima)</option>
                <option value="Sedang Dipinjam">Sedang Dipinjam</option>
                <option value="Menunggu Konfirmasi Pengembalian">Menunggu Konfirmasi Pengembalian</option>
                <option value="Selesai / Dikembalikan">Selesai / Dikembalikan</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>

            {/* Requests Table */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                    <th className="py-3 px-4 font-semibold">Nomor Permohonan</th>
                    <th className="py-3 px-4 font-semibold">Bidang &amp; Pemohon</th>
                    <th className="py-3 px-4 font-semibold">Fasilitas / Barang BMD</th>
                    <th className="py-3 px-4 font-semibold">Waktu Pinjam</th>
                    <th className="py-3 px-4 font-semibold">Durasi Proses (SLA)</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Berkas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Memuat daftar permohonan dari Firestore...
                      </td>
                    </tr>
                  ) : filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Belum ada permohonan yang sesuai dengan pencarian atau filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F294A] whitespace-nowrap">
                          <div>{r.nomorPermohonan}</div>
                          {r.formulir3?.pengesahanKepalaDinas && (
                            <div className="text-[11px] font-sans font-semibold text-emerald-700 inline-flex items-center gap-1 mt-0.5">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Izin Terbit ({r.formulir3.pengesahanKepalaDinas.metode})</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 text-xs">{r.ownerBidang}</div>
                          <div className="text-xs text-slate-600">
                            {r.formulir1.identitas.nama}
                            {r.formulir1.eksternal?.isExternal && (
                              <span className="ml-1.5 text-[11px] font-semibold text-blue-800">
                                &middot; Luar Instansi
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 text-xs sm:text-sm">
                            {r.formulir1.barang.namaSpesifikasiBarang}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            NIBAR {r.formulir1.barang.nibarEbmd} &middot; {r.formulir1.barang.jumlahUnit} unit
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          <div>{formatTanggalSingkat(r.formulir1.barang.waktuMulai)}</div>
                          <div className="text-slate-500">s.d. {formatTanggalSingkat(r.formulir1.barang.waktuSelesai)}</div>
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                          <div className="font-medium text-slate-800">{r.sla?.durasiLabel}</div>
                          {r.sla?.melewati1HariKerja && (
                            <div className="text-amber-700 font-semibold mt-0.5">Melewati 1 Hari Kerja</div>
                          )}
                          {r.sla?.terlambatPengembalian && (
                            <div className="text-red-700 font-semibold mt-0.5">Terlambat Kembali</div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {(() => {
                            const statusMeta = getCompactStatusDisplay(r.status);
                            return (
                              <div>
                                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} aria-hidden="true" />
                                  <span className={statusMeta.textClass}>{statusMeta.label}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">{statusMeta.detail}</div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openRequestInContext(r)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-[#0F294A] hover:text-white rounded-md transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Buka Berkas</span>
                            </button>
                            {canDeleteRequest && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError('');
                                  setDeleteTarget(r);
                                }}
                                title="Hapus berkas permohonan"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* In-app Confirmation Modal for Deleting Loan Request */}
      {deleteTarget && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="delete-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
                    Hapus Formulir Permohonan?
                  </h3>
                  <p className="text-xs text-slate-500">Tindakan ini akan menghapus berkas secara permanen dari Firestore.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                aria-label="Tutup dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Nomor Permohonan</span>
                <span className="font-mono font-bold text-[#0F294A]">{deleteTarget.nomorPermohonan}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Pemohon / Bidang</span>
                <span className="font-semibold text-slate-900 text-right">{deleteTarget.formulir1.identitas.nama}</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 shrink-0">Fasilitas</span>
                <span className="font-medium text-slate-800 text-right">
                  {deleteTarget.formulir1.barang.namaSpesifikasiBarang}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold text-slate-800 text-right">{deleteTarget.status}</span>
              </div>
            </div>

            {deleteError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">{deleteError}</div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteRequest()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Menghapus...' : 'Ya, Hapus Permohonan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
