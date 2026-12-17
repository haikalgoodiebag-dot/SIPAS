import React, { useEffect, useState } from 'react';
import { PackagePlus, Printer, RefreshCw, Search, Shield, UserPlus, X } from 'lucide-react';
import {
  BIDANG_OPTIONS,
  formatTanggalSingkat,
  JENIS_FASILITAS_LIST,
} from '../constants/officialData';
import {
  createAssetAdmin,
  fetchAllUsersAdmin,
  provisionOperationalAccountsAdmin,
  toggleAssetAvailabilityAdmin,
  updateUserAdmin,
} from '../services/firestoreService';
import { seedInitialSipasData, seedSampleAssetsOnly } from '../services/seedData';
import type { AssetItem, AuthUser, LoanRequest, PublicUserOption, UserRole } from '../types';
import { OfficialKopSurat } from './OfficialCrest';

interface ReportsViewProps {
  requests: LoanRequest[];
  onSelectRequest: (req: LoanRequest) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ requests, onSelectRequest }) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [bidangFilter, setBidangFilter] = useState('ALL');

  const bidangOptions = Array.from(new Set(requests.map((r) => r.ownerBidang)));

  const filtered = requests.filter((r) => {
    const createdMs = new Date(r.createdAt).getTime();
    if (startDate) {
      const sMs = new Date(`${startDate}T00:00:00`).getTime();
      if (createdMs < sMs) return false;
    }
    if (endDate) {
      const eMs = new Date(`${endDate}T23:59:59`).getTime();
      if (createdMs > eMs) return false;
    }
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    if (bidangFilter !== 'ALL' && r.ownerBidang !== bidangFilter) return false;
    return true;
  });

  const totalCount = filtered.length;
  const slaPatuh = filtered.filter((r) => r.sla && !r.sla.melewati1HariKerja && r.handoverAt).length;
  const slaLewat = filtered.filter((r) => r.sla?.melewati1HariKerja).length;
  const terlambatKembali = filtered.filter((r) => r.sla?.terlambatPengembalian).length;
  const adaInsiden = filtered.filter((r) => r.formulir4B?.adaInsiden === 'Ya').length;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-6 print-surface">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A]">Rekap Laporan Peminjaman Aset Per Periode</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pantau kepatuhan indikator layanan 1 hari kerja, keterlambatan pengembalian, dan catatan insiden.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Cetak PDF Rekap Laporan</span>
        </button>
      </div>

      {/* Filters */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-md p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Bidang</label>
          <select
            value={bidangFilter}
            onChange={(e) => setBidangFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Bidang</option>
            {bidangOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Status Permohonan</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Status</option>
            <option value="Diajukan">Diajukan</option>
            <option value="Dikembalikan untuk Dilengkapi">Dikembalikan untuk Dilengkapi</option>
            <option value="Terverifikasi (Menunggu Persetujuan Kasubbag)">Menunggu Persetujuan Kasubbag</option>
            <option value="Disetujui (Proses Paraf & Pengesahan Surat Izin)">Proses Paraf &amp; Pengesahan</option>
            <option value="Surat Izin Terbit (Siap Serah Terima)">Surat Izin Terbit</option>
            <option value="Sedang Dipinjam">Sedang Dipinjam</option>
            <option value="Menunggu Konfirmasi Pengembalian">Menunggu Konfirmasi Pengembalian</option>
            <option value="Selesai / Dikembalikan">Selesai / Dikembalikan</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
      </div>

      <OfficialKopSurat subtitle="Rekapitulasi Laporan Peminjaman & Pengawasan Aset BMD" />

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Total Permohonan</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{totalCount}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Patuh &le; 1 Hari Kerja</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{slaPatuh}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Melewati 1 Hari Kerja</p>
          <p className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{slaLewat}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Terlambat Kembali</p>
          <p className="text-xl font-bold text-red-700 mt-1 tabular-nums">{terlambatKembali}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Insiden Tercatat</p>
          <p className="text-xl font-bold text-red-700 mt-1 tabular-nums">{adaInsiden}</p>
        </div>
      </div>

      {/* Report Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th className="py-2.5 px-3 font-semibold">Nomor</th>
              <th className="py-2.5 px-3 font-semibold">Tanggal Ajuan</th>
              <th className="py-2.5 px-3 font-semibold">Unit Bidang &amp; Pemohon</th>
              <th className="py-2.5 px-3 font-semibold">Aset BMD (NIBAR)</th>
              <th className="py-2.5 px-3 font-semibold">Durasi / SLA</th>
              <th className="py-2.5 px-3 font-semibold">Status &amp; Insiden</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Tidak ada data permohonan pada periode/filter yang dipilih.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0F294A] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(r)}
                      className="hover:underline cursor-pointer"
                    >
                      {r.nomorPermohonan}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatTanggalSingkat(r.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{r.ownerBidang}</div>
                    <div className="text-slate-600">{r.formulir1.identitas.nama}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">{r.formulir1.barang.namaSpesifikasiBarang}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {r.formulir1.barang.nibarEbmd} &middot; {r.formulir1.barang.jumlahUnit} unit
                    </div>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums">
                    <div>{r.sla?.durasiLabel}</div>
                    {r.sla?.melewati1HariKerja && (
                      <div className="text-amber-700 font-semibold">Melewati 1 Hari Kerja</div>
                    )}
                    {r.sla?.terlambatPengembalian && (
                      <div className="text-red-700 font-semibold">Terlambat Kembali</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{r.status}</div>
                    {r.formulir4B && (
                      <div className={r.formulir4B.adaInsiden === 'Ya' ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                        Insiden: {r.formulir4B.adaInsiden}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface AssetsCatalogViewProps {
  user: AuthUser;
  assets: AssetItem[];
  onAssetsChanged: () => void;
}

export const AssetsCatalogView: React.FC<AssetsCatalogViewProps> = ({ user, assets, onAssetsChanged }) => {
  const canManageAssets =
    user.role === 'admin' || user.trueRole === 'admin' || user.role === 'pengurus_barang';
  const [seedingSample, setSeedingSample] = useState(false);
  const [submittingAsset, setSubmittingAsset] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [newAsset, setNewAsset] = useState({
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: 1,
    kondisiDefault: 'Baik' as 'Baik' | 'Kurang Baik',
    kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
    lokasiPenyimpanan: 'Gedung Depo Arsip',
  });

  const handleLoadSampleAssets = async () => {
    setErr('');
    setMsg('');
    setSeedingSample(true);
    try {
      const added = await seedSampleAssetsOnly(assets);
      setMsg(
        added > 0
          ? `${added} contoh aset BMD resmi berhasil ditambahkan ke Firestore untuk bahan percobaan.`
          : 'Seluruh 10 contoh aset BMD sudah tersedia di Firestore.'
      );
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat contoh data aset BMD.');
    } finally {
      setSeedingSample(false);
    }
  };

  const handleToggleAsset = async (asset: AssetItem) => {
    setErr('');
    setMsg('');
    try {
      await toggleAssetAvailabilityAdmin(asset);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui status ketersediaan aset.');
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setSubmittingAsset(true);
    try {
      await createAssetAdmin(newAsset);
      setNewAsset({
        nama: '',
        spesifikasi: '',
        nibar: '',
        jumlahTotal: 1,
        kondisiDefault: 'Baik',
        kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
        lokasiPenyimpanan: 'Gedung Depo Arsip',
      });
      setMsg('Aset BMD baru berhasil ditambahkan ke inventaris Firestore.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menambahkan aset baru.');
    } finally {
      setSubmittingAsset(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A]">
            Inventaris Fasilitas &amp; Aset BMD ({assets.length} Item)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Daftar barang dan fasilitas kantor milik Dinas Perpustakaan dan Kearsipan Kota Banjarmasin yang dapat
            diajukan pada Formulir 1.
          </p>
        </div>

        {assets.length < 10 && (
          <button
            type="button"
            disabled={seedingSample}
            onClick={() => void handleLoadSampleAssets()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{seedingSample ? 'Memuat Contoh Aset...' : 'Muat 10 Contoh Data Aset BMD (Percobaan)'}</span>
          </button>
        )}
      </div>

      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">{msg}</div>}
      {err && <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">{err}</div>}

      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
        {assets.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="relative sm:col-span-8">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Cari nama aset, spesifikasi, NIBAR, atau lokasi penyimpanan..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-300 rounded-md"
              />
              {assetSearch && (
                <button
                  type="button"
                  onClick={() => setAssetSearch('')}
                  aria-label="Bersihkan pencarian aset"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="sm:col-span-4">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="ALL">Semua Kategori</option>
                {Array.from(new Set(assets.map((a) => a.kategori).filter(Boolean))).map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold">Nama &amp; Spesifikasi Aset</th>
                <th className="py-2.5 px-3 font-semibold">NIBAR e-BMD</th>
                <th className="py-2.5 px-3 font-semibold">Stok</th>
                <th className="py-2.5 px-3 font-semibold">Kondisi</th>
                <th className="py-2.5 px-3 font-semibold">Lokasi Penyimpanan</th>
                <th className="py-2.5 px-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Belum ada data aset di Firestore. Klik tombol{' '}
                    <strong>&ldquo;Muat 10 Contoh Data Aset BMD (Percobaan)&rdquo;</strong> di atas untuk mengisi
                    inventaris contoh.
                  </td>
                </tr>
              ) : (() => {
                const q = assetSearch.trim().toLowerCase();
                const filteredAssets = assets.filter((a) => {
                  if (categoryFilter !== 'ALL' && a.kategori !== categoryFilter) return false;
                  if (!q) return true;
                  return `${a.nama} ${a.spesifikasi} ${a.nibar} ${a.kategori} ${a.lokasiPenyimpanan}`
                    .toLowerCase()
                    .includes(q);
                });
                if (filteredAssets.length === 0) {
                  return (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Tidak ada aset yang sesuai dengan pencarian &ldquo;{assetSearch}&rdquo;.
                      </td>
                    </tr>
                  );
                }
                return filteredAssets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{a.nama}</div>
                      <div className="text-slate-500">
                        [{a.kategori}] {a.spesifikasi}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{a.nibar}</td>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{a.jumlahTotal} unit</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{a.kondisiDefault}</td>
                    <td className="py-2.5 px-3 text-slate-700">{a.lokasiPenyimpanan}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {canManageAssets ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleAsset(a)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                            a.tersedia
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {a.tersedia ? 'Tersedia' : 'Nonaktif / Perbaikan'}
                        </button>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-semibold rounded ${
                            a.tersedia
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {a.tersedia ? 'Tersedia' : 'Nonaktif / Perbaikan'}
                        </span>
                      )}
                    </td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>

        {canManageAssets && (
          <form onSubmit={handleCreateAsset} className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <PackagePlus className="w-4 h-4" />
              <span>Tambah Aset BMD Baru (Khusus Pengurus Barang &amp; Administrator)</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Nama Aset / Fasilitas"
                value={newAsset.nama}
                onChange={(e) => setNewAsset({ ...newAsset, nama: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                required
                placeholder="Spesifikasi Ringkas"
                value={newAsset.spesifikasi}
                onChange={(e) => setNewAsset({ ...newAsset, spesifikasi: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                required
                placeholder="NIBAR e-BMD"
                value={newAsset.nibar}
                onChange={(e) => setNewAsset({ ...newAsset, nibar: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
              />
              <select
                value={newAsset.kategori}
                onChange={(e) => setNewAsset({ ...newAsset, kategori: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              >
                {JENIS_FASILITAS_LIST.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                required
                placeholder="Jumlah Total"
                value={newAsset.jumlahTotal}
                onChange={(e) => setNewAsset({ ...newAsset, jumlahTotal: Math.max(1, Number(e.target.value || 1)) })}
                className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
              />
              <input
                type="text"
                placeholder="Lokasi Penyimpanan"
                value={newAsset.lokasiPenyimpanan}
                onChange={(e) => setNewAsset({ ...newAsset, lokasiPenyimpanan: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <select
                value={newAsset.kondisiDefault}
                onChange={(e) => setNewAsset({ ...newAsset, kondisiDefault: e.target.value as 'Baik' | 'Kurang Baik' })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              >
                <option value="Baik">Kondisi: Baik</option>
                <option value="Kurang Baik">Kondisi: Kurang Baik</option>
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingAsset}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded cursor-pointer disabled:opacity-60"
              >
                {submittingAsset ? 'Menyimpan...' : 'Tambah Aset ke Daftar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

interface AdminPanelViewProps {
  user: AuthUser;
  assets: AssetItem[];
  onAssetsChanged: () => void;
  onDemoReset: () => void;
  onCurrentUserUpdated?: () => void | Promise<void>;
}

const ALL_UNIT_OPTIONS = [
  ...BIDANG_OPTIONS,
  'Subbagian Umum dan Kepegawaian',
  'Pimpinan Dinas',
];

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  user,
  assets,
  onAssetsChanged,
  onDemoReset,
  onCurrentUserUpdated,
}) => {
  const isTrueAdmin = (user.trueRole || user.role) === 'admin';
  const [adminUsers, setAdminUsers] = useState<PublicUserOption[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [provisioningAccounts, setProvisioningAccounts] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const [namaDrafts, setNamaDrafts] = useState<Record<string, string>>({});
  const [usernameDrafts, setUsernameDrafts] = useState<Record<string, string>>({});
  const [jabatanDrafts, setJabatanDrafts] = useState<Record<string, string>>({});
  const [nipDrafts, setNipDrafts] = useState<Record<string, string>>({});

  const [newAsset, setNewAsset] = useState({
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: 1,
    kondisiDefault: 'Baik' as 'Baik' | 'Kurang Baik',
    kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
    lokasiPenyimpanan: 'Gedung Depo Arsip',
  });

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const list = await fetchAllUsersAdmin();
      setAdminUsers(list);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat daftar akun dari Firestore.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (isTrueAdmin) {
      void loadUsers();
    }
  }, [isTrueAdmin]);

  if (!isTrueAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-red-700">
        Akses khusus Administrator.
      </div>
    );
  }

  const handleUpdateUser = async (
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
  ) => {
    setErr('');
    setMsg('');
    setSavingUserId(target.id);
    try {
      await updateUserAdmin(target, updates);
      setNamaDrafts((prev) => {
        const next = { ...prev };
        if (updates.nama !== undefined) delete next[target.id];
        return next;
      });
      setUsernameDrafts((prev) => {
        const next = { ...prev };
        if (updates.username !== undefined) delete next[target.id];
        return next;
      });
      setJabatanDrafts((prev) => {
        const next = { ...prev };
        if (updates.jabatan !== undefined) delete next[target.id];
        return next;
      });
      setNipDrafts((prev) => {
        const next = { ...prev };
        if (updates.nip !== undefined) delete next[target.id];
        return next;
      });
      setMsg(`Pengaturan akun "${updates.nama ?? target.nama}" berhasil diperbarui di Firestore dan portal masuk.`);
      await loadUsers();
      if (target.id === user.id && onCurrentUserUpdated) {
        await onCurrentUserUpdated();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui akun.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await createAssetAdmin(newAsset);
      setNewAsset({
        nama: '',
        spesifikasi: '',
        nibar: '',
        jumlahTotal: 1,
        kondisiDefault: 'Baik',
        kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
        lokasiPenyimpanan: 'Gedung Depo Arsip',
      });
      setMsg('Aset BMD baru berhasil ditambahkan ke Firestore.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menambah aset.');
    }
  };

  const handleToggleAsset = async (asset: AssetItem) => {
    setErr('');
    try {
      await toggleAssetAvailabilityAdmin(asset);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui status aset.');
    }
  };

  const handleSeedOrResetFirestore = async () => {
    setErr('');
    setMsg('');
    setSeeding(true);
    try {
      await seedInitialSipasData(user);
      setConfirmReset(false);
      setMsg('Data awal (10 Aset BMD, 4 contoh permohonan, notifikasi, dan arsip TTE) berhasil dimuat ke Firestore.');
      onDemoReset();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat data awal Firestore.');
    } finally {
      setSeeding(false);
    }
  };

  const handleProvisionAccounts = async () => {
    setErr('');
    setMsg('');
    setProvisioningAccounts(true);
    try {
      const res = await provisionOperationalAccountsAdmin();
      if (res.operationNotAllowed) {
        setErr(
          'Penyedia autentikasi Email/Password belum diaktifkan di Firebase Console proyek gen-lang-client-0831384960. Aktifkan Email/Password pada menu Authentication > Sign-in method terlebih dahulu.'
        );
      } else {
        setMsg(
          `Sinkronisasi akun operasional selesai: ${res.created} akun baru dibuat, ${res.existing} akun sudah terdaftar.`
        );
        await loadUsers();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menyiapkan akun operasional.');
    } finally {
      setProvisioningAccounts(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <Shield className="w-5 h-5" />
            <span>Panel Administrator SIPAS DISPERSIP (Firestore Cloud)</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Kelola akun kata sandi unit bidang &amp; pejabat struktural, Administrator Google Auth, NIP pejabat, daftar
            aset BMD, atau muat data awal sistem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={provisioningAccounts}
            onClick={() => void handleProvisionAccounts()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{provisioningAccounts ? 'Menyiapkan Akun...' : 'Siapkan 8 Akun Operasional'}</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat / Reset Data Awal</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5 text-xs">
              <span className="font-semibold text-amber-950">Muat 10 aset BMD &amp; contoh berkas?</span>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedOrResetFirestore()}
                className="px-2.5 py-1 bg-[#0F294A] text-white font-semibold rounded cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Memuat...' : 'Ya, Muat'}
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-slate-700 hover:underline cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">{msg}</div>}
      {err && <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">{err}</div>}

      {/* Kelola Akun Operasional & Administrator */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#0F294A]">Kelola Akun Pengguna, Peran &amp; Unit Bidang</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Hanya Administrator yang menggunakan <strong>Masuk dengan Akun Google</strong>. Akun pemohon per bidang dan
            pejabat struktural masuk menggunakan username dan kata sandi masing-masing.
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold">Nama &amp; Identitas Login</th>
                <th className="py-2.5 px-3 font-semibold">Unit Bidang</th>
                <th className="py-2.5 px-3 font-semibold">Peran Sistem</th>
                <th className="py-2.5 px-3 font-semibold">NIP Pejabat / Pegawai</th>
                <th className="py-2.5 px-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loadingUsers ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Memuat daftar akun dari Firestore...
                  </td>
                </tr>
              ) : adminUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Belum ada pengguna terdaftar.
                  </td>
                </tr>
              ) : (
                adminUsers.map((u) => {
                  const namaVal = namaDrafts[u.id] ?? u.nama;
                  const usernameVal = usernameDrafts[u.id] ?? u.username;
                  const jabatanVal = jabatanDrafts[u.id] ?? u.jabatan;
                  const identityDirty =
                    namaVal.trim() !== u.nama ||
                    usernameVal.trim() !== u.username ||
                    jabatanVal.trim() !== u.jabatan;
                  const isRowSaving = savingUserId === u.id;

                  return (
                    <tr key={u.id} className="align-top">
                      <td className="py-2.5 px-3 min-w-[260px]">
                        <div className="space-y-1.5">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Nama Lengkap / Unit
                            </label>
                            <input
                              type="text"
                              value={namaVal}
                              onChange={(e) => setNamaDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                              placeholder="Nama lengkap atau unit"
                              className="w-full px-2 py-1 text-xs font-semibold text-slate-900 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#0F294A]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Identitas Login (Username)
                            </label>
                            <input
                              type="text"
                              value={usernameVal}
                              onChange={(e) => setUsernameDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                              placeholder="Username login"
                              className="w-full px-2 py-1 text-xs font-mono text-slate-800 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#0F294A]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Jabatan
                            </label>
                            <input
                              type="text"
                              value={jabatanVal}
                              onChange={(e) => setJabatanDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                              placeholder="Jabatan"
                              className="w-full px-2 py-1 text-xs text-slate-700 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#0F294A]"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="font-mono text-[10px] text-slate-400 truncate max-w-[175px]" title={u.email || u.username}>
                              Auth: {u.email || u.username}
                            </span>
                            <button
                              type="button"
                              disabled={isRowSaving}
                              onClick={() =>
                                void handleUpdateUser(u, {
                                  nama: namaVal.trim(),
                                  username: usernameVal.trim(),
                                  jabatan: jabatanVal.trim(),
                                })
                              }
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap ${
                                identityDirty
                                  ? 'bg-[#0F294A] text-white hover:bg-[#173a66]'
                                  : 'bg-slate-100 text-[#0F294A] hover:bg-slate-200'
                              }`}
                            >
                              {isRowSaving ? 'Menyimpan...' : 'Simpan'}
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={u.bidang}
                          disabled={isRowSaving}
                          onChange={(e) => void handleUpdateUser(u, { bidang: e.target.value })}
                          className="px-2 py-1 border border-slate-300 rounded bg-white text-xs max-w-[230px]"
                        >
                          {!ALL_UNIT_OPTIONS.includes(u.bidang) && (
                            <option value={u.bidang}>{u.bidang}</option>
                          )}
                          {ALL_UNIT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={u.role}
                          disabled={isRowSaving}
                          onChange={(e) => void handleUpdateUser(u, { role: e.target.value as UserRole })}
                          className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                        >
                          <option value="pemohon">Pemohon Bidang</option>
                          <option value="pemohon_eksternal">Pemohon Luar Instansi</option>
                          <option value="pengurus_barang">Pengurus Barang</option>
                          <option value="kasubbag_umpeg">Kasubbag Umum &amp; Kepegawaian</option>
                          <option value="sekretaris">Sekretaris Dinas</option>
                          <option value="kepala_dinas">Kepala Dinas</option>
                          <option value="admin">Administrator</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder={u.nip || 'Masukkan NIP'}
                            value={nipDrafts[u.id] ?? u.nip}
                            onChange={(e) => setNipDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                            className="w-36 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            disabled={isRowSaving}
                            onClick={() => void handleUpdateUser(u, { nip: (nipDrafts[u.id] ?? u.nip).trim() || '-' })}
                            className="px-2.5 py-1 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 rounded cursor-pointer disabled:opacity-60"
                          >
                            Simpan
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={isRowSaving}
                          onClick={() => void handleUpdateUser(u, { active: !u.active })}
                          className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer disabled:opacity-60 ${
                            u.active
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {u.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Kelola Daftar Aset BMD */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F294A]">Daftar Aset &amp; Fasilitas Kantor BMD ({assets.length} Item)</h3>
          {assets.length < 10 && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setErr('');
                setMsg('');
                setSeeding(true);
                try {
                  const added = await seedSampleAssetsOnly(assets);
                  setMsg(`${added} contoh aset BMD berhasil dimuat ke Firestore.`);
                  onAssetsChanged();
                } catch (e) {
                  setErr(e instanceof Error ? e.message : 'Gagal memuat contoh aset BMD.');
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F294A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat 10 Contoh Data Aset</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold">Nama &amp; Spesifikasi</th>
                <th className="py-2.5 px-3 font-semibold">NIBAR e-BMD</th>
                <th className="py-2.5 px-3 font-semibold">Stok</th>
                <th className="py-2.5 px-3 font-semibold">Lokasi Simpan</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ketersediaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Belum ada aset BMD di Firestore. Klik "Muat / Reset Data Awal" atau tambahkan aset baru di bawah.
                  </td>
                </tr>
              ) : (
                assets.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{a.nama}</div>
                      <div className="text-slate-500">
                        [{a.kategori}] {a.spesifikasi}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{a.nibar}</td>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{a.jumlahTotal} unit</td>
                    <td className="py-2.5 px-3 text-slate-700">{a.lokasiPenyimpanan}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleToggleAsset(a)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                          a.tersedia
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {a.tersedia ? 'Tersedia' : 'Nonaktif / Perbaikan'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleCreateAsset} className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <PackagePlus className="w-4 h-4" />
            <span>Tambah Aset BMD Baru</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Nama Aset / Fasilitas"
              value={newAsset.nama}
              onChange={(e) => setNewAsset({ ...newAsset, nama: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              required
              placeholder="Spesifikasi Ringkas"
              value={newAsset.spesifikasi}
              onChange={(e) => setNewAsset({ ...newAsset, spesifikasi: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              required
              placeholder="NIBAR e-BMD"
              value={newAsset.nibar}
              onChange={(e) => setNewAsset({ ...newAsset, nibar: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <select
              value={newAsset.kategori}
              onChange={(e) => setNewAsset({ ...newAsset, kategori: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            >
              {JENIS_FASILITAS_LIST.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              required
              placeholder="Jumlah Total"
              value={newAsset.jumlahTotal}
              onChange={(e) => setNewAsset({ ...newAsset, jumlahTotal: Math.max(1, Number(e.target.value || 1)) })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <input
              type="text"
              placeholder="Lokasi Penyimpanan"
              value={newAsset.lokasiPenyimpanan}
              onChange={(e) => setNewAsset({ ...newAsset, lokasiPenyimpanan: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <select
              value={newAsset.kondisiDefault}
              onChange={(e) => setNewAsset({ ...newAsset, kondisiDefault: e.target.value as 'Baik' | 'Kurang Baik' })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            >
              <option value="Baik">Kondisi: Baik</option>
              <option value="Kurang Baik">Kondisi: Kurang Baik</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded cursor-pointer"
            >
              Tambah Aset ke Daftar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
