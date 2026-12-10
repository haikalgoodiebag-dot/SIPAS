import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCheck,
  Clock,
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
import { formatTanggalIndonesia, formatTanggalSingkat } from '../constants/officialData';
import type { AppNotification, AssetItem, AuthUser, LoanRequest } from '../types';
import { apiFetch } from '../utils/api';
import { Formulir1View } from './Formulir1View';
import { Formulir2View } from './Formulir2View';
import { Formulir3View } from './Formulir3View';
import { Formulir4View } from './Formulir4View';
import { AdminPanelView, ReportsView } from './ReportsAndAdminView';

interface WorkspaceDashboardProps {
  user: AuthUser;
  demoMode: boolean;
  onLogout: () => void;
  onOpenVerifyTte: (code?: string) => void;
  onOpenBlankForms: (formNum?: 1 | 2 | 3 | 4) => void;
}

type MainSection = 'requests' | 'reports' | 'admin';
type FormTab = 'f1' | 'f2' | 'f3' | 'f4' | 'log';

export const WorkspaceDashboard: React.FC<WorkspaceDashboardProps> = ({
  user,
  demoMode,
  onLogout,
  onOpenVerifyTte,
  onOpenBlankForms,
}) => {
  const [section, setSection] = useState<MainSection>('requests');
  const [requests, setRequests] = useState<LoanRequest[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Detail & Form state
  const [creatingNew, setCreatingNew] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FormTab>('f1');

  // Notification Bell Popover
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');

  // Delete request confirmation modal (Khusus Pengurus Barang & Kasubbag Umpeg)
  const [deleteTarget, setDeleteTarget] = useState<LoanRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const canDeleteRequest = user.role === 'pengurus_barang' || user.role === 'kasubbag_umpeg';

  const fetchAllWorkspaceData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, assetRes, notifRes] = await Promise.all([
        apiFetch<{ requests: LoanRequest[] }>('/api/requests'),
        apiFetch<{ assets: AssetItem[] }>('/api/assets'),
        apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),
      ]);
      setRequests(reqRes.requests);
      setAssets(assetRes.assets);
      setNotifications(notifRes.notifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data ruang kerja.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllWorkspaceData();
  }, [fetchAllWorkspaceData]);

  const selectedRequest = requests.find((r) => r.id === selectedRequestId) || null;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleNotifications = notifFilter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const openRequestInContext = (req: LoanRequest) => {
    setCreatingNew(false);
    setSection('requests');
    setSelectedRequestId(req.id);
    // Automatically jump to the most relevant tab for current status & user role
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
        await apiFetch(`/api/notifications/${notif.id}/read`, { method: 'POST' });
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
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  };

  const handleRequestUpdated = async (updated: LoanRequest) => {
    setCreatingNew(false);
    setSelectedRequestId(updated.id);
    await fetchAllWorkspaceData();
  };

  const handleConfirmDeleteRequest = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const res = await apiFetch<{ ok: boolean; deletedId: string; message: string }>(
        `/api/requests/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      if (selectedRequestId === deleteTarget.id) {
        setSelectedRequestId(null);
      }
      setActionNotice(res.message || `Permohonan ${deleteTarget.nomorPermohonan} berhasil dihapus.`);
      setDeleteTarget(null);
      await fetchAllWorkspaceData();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus berkas permohonan.');
    } finally {
      setDeleting(false);
    }
  };

  // Active warnings summary for banner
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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Workspace Header */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#0F294A] whitespace-nowrap shrink-0">
              SIPAS DISPERSIP
            </span>
            <nav className="hidden md:flex items-center gap-5 text-xs sm:text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setSection('requests');
                  setCreatingNew(false);
                }}
                className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0F294A] ${
                  section === 'requests' ? 'text-[#0F294A] font-semibold underline underline-offset-4' : ''
                }`}
              >
                Permohonan Aset
              </button>
              <button
                type="button"
                onClick={() => setSection('reports')}
                className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0F294A] ${
                  section === 'reports' ? 'text-[#0F294A] font-semibold underline underline-offset-4' : ''
                }`}
              >
                Rekap Laporan
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setSection('admin')}
                  className={`whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0F294A] ${
                    section === 'admin' ? 'text-[#0F294A] font-semibold underline underline-offset-4' : ''
                  }`}
                >
                  Administrator
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenVerifyTte()}
                className="whitespace-nowrap shrink-0 cursor-pointer hover:text-[#0F294A]"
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
            }}
            className={`whitespace-nowrap shrink-0 ${section === 'requests' ? 'text-[#0F294A] font-bold' : ''}`}
          >
            Permohonan
          </button>
          <button
            type="button"
            onClick={() => setSection('reports')}
            className={`whitespace-nowrap shrink-0 ${section === 'reports' ? 'text-[#0F294A] font-bold' : ''}`}
          >
            Rekap Laporan
          </button>
          {user.role === 'admin' && (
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

      {/* Demo Mode Banner */}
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

      {/* Active Warning Banner */}
      {(slaBreaches.length > 0 || overdueReturns.length > 0 || unreadCount > 0) && (
        <div className="no-print bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              {slaBreaches.length > 0 && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{slaBreaches.length} permohonan melewati standar 1 hari kerja</span>
                </span>
              )}
              {overdueReturns.length > 0 && (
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

        {section === 'reports' ? (
          <ReportsView
            requests={requests}
            onSelectRequest={(r) => openRequestInContext(r)}
          />
        ) : section === 'admin' ? (
          <AdminPanelView
            user={user}
            assets={assets}
            onAssetsChanged={() => void fetchAllWorkspaceData()}
            onDemoReset={() => {
              setSelectedRequestId(null);
              void fetchAllWorkspaceData();
            }}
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
              onSaved={(created) => void handleRequestUpdated(created)}
              onCancelCreate={() => setCreatingNew(false)}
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
                  <span>Kembali ke Daftar Permohonan</span>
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
                request={selectedRequest}
                onSaved={(updated) => void handleRequestUpdated(updated)}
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
                    untuk akuntabilitas pengawasan Barang Milik Daerah.
                  </p>
                </div>

                <div className="divide-y divide-slate-200">
                  {selectedRequest.activityLog.map((log) => (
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
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Requests List View */
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-[#0F294A]">
                  {user.role === 'pemohon'
                    ? `Daftar Permohonan Aset — ${user.bidang}`
                    : 'Daftar Seluruh Permohonan Peminjaman Aset'}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  {user.role === 'pemohon'
                    ? 'Anda hanya melihat permohonan milik bidang Anda (pembatasan ditegakkan di backend).'
                    : 'Pantau, verifikasi, paraf, dan sahkan berkas permohonan peminjaman fasilitas kantor.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenBlankForms(1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#0F294A] bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Blangko Kosong (1–4)</span>
                </button>
                {(user.role === 'pemohon' || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => setCreatingNew(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajukan Permohonan (Formulir 1)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row gap-3">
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
                        Memuat daftar permohonan...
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
                          <div className="text-xs text-slate-600">{r.formulir1.identitas.nama}</div>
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
                        <td className="py-3 px-4 text-xs font-semibold text-slate-800">{r.status}</td>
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
                  <p className="text-xs text-slate-500">Tindakan ini akan menghapus berkas dari daftar aktif.</p>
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
