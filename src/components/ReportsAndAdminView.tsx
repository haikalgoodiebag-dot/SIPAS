import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  PackagePlus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ASSET_BORROW_SCOPE_LABELS,
  BIDANG_OPTIONS,
  formatTanggalSingkat,
  JENIS_FASILITAS_LIST,
  normalizeAssetBorrowScope,
} from '../constants/officialData';
import {
  clearAssetExcelSchema,
  createAssetAdmin,
  deleteAssetAdmin,
  deleteAssetsBatchAdmin,
  fetchAllUsersAdmin,
  provisionOperationalAccountsAdmin,
  toggleAssetAvailabilityAdmin,
  updateAssetAccessScopeAdmin,
  updateUserAdmin,
} from '../services/firestoreService';
import { seedInitialSipasData, seedSampleAssetsOnly } from '../services/seedData';
import type {
  AssetBorrowScope,
  AssetExcelSchemaConfig,
  AssetItem,
  AuthUser,
  LoanRequest,
  PublicUserOption,
  UserRole,
} from '../types';
import { AssetExcelUploadPanel } from './AssetExcelUploadPanel';
import { OfficialKopSurat } from './OfficialCrest';

function getExcelDisplayColumns(excelSchema?: AssetExcelSchemaConfig | null): string[] {
  if (!excelSchema || !Array.isArray(excelSchema.columns)) return [];
  return excelSchema.columns.filter(
    (col) => col !== excelSchema.mapping.aksesPeminjaman && col !== excelSchema.mapping.tersedia
  );
}

function getExtraUnmappedColumns(excelSchema?: AssetExcelSchemaConfig | null): string[] {
  if (!excelSchema || !Array.isArray(excelSchema.columns)) return [];
  const mappedCols = new Set(Object.values(excelSchema.mapping).filter(Boolean));
  return excelSchema.columns.filter((col) => !mappedCols.has(col));
}

function getAssetCellValue(asset: AssetItem, col: string, schema: AssetExcelSchemaConfig): string {
  const customVal = asset.customFields?.[col];
  if (customVal !== undefined && customVal !== '') return customVal;
  if (col === schema.mapping.nama) return asset.nama;
  if (col === schema.mapping.spesifikasi) return asset.spesifikasi || '-';
  if (col === schema.mapping.nibar) return asset.nibar || '-';
  if (col === schema.mapping.jumlahTotal) return String(asset.jumlahTotal);
  if (col === schema.mapping.kondisiDefault) return asset.kondisiDefault;
  if (col === schema.mapping.kategori) return asset.kategori;
  if (col === schema.mapping.lokasiPenyimpanan) return asset.lokasiPenyimpanan;
  return '-';
}

function buildCustomFieldsForManualAsset(
  newAsset: {
    nama: string;
    spesifikasi: string;
    nibar: string;
    jumlahTotal: number;
    kondisiDefault: 'Baik' | 'Kurang Baik';
    kategori: string;
    lokasiPenyimpanan: string;
    aksesPeminjaman: AssetBorrowScope;
  },
  extraFields: Record<string, string>,
  excelSchema?: AssetExcelSchemaConfig | null
): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(extraFields)) {
    const trimmed = v.trim();
    if (trimmed) out[k] = trimmed;
  }
  if (excelSchema && excelSchema.columns.length > 0) {
    const { mapping } = excelSchema;
    if (mapping.nama) out[mapping.nama] = newAsset.nama.trim();
    if (mapping.spesifikasi && newAsset.spesifikasi.trim()) out[mapping.spesifikasi] = newAsset.spesifikasi.trim();
    if (mapping.nibar && newAsset.nibar.trim()) out[mapping.nibar] = newAsset.nibar.trim();
    if (mapping.jumlahTotal) out[mapping.jumlahTotal] = String(newAsset.jumlahTotal);
    if (mapping.kondisiDefault) out[mapping.kondisiDefault] = newAsset.kondisiDefault;
    if (mapping.kategori && newAsset.kategori.trim()) out[mapping.kategori] = newAsset.kategori.trim();
    if (mapping.lokasiPenyimpanan && newAsset.lokasiPenyimpanan.trim()) {
      out[mapping.lokasiPenyimpanan] = newAsset.lokasiPenyimpanan.trim();
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

interface DeleteAssetConfirmModalProps {
  targets: AssetItem[];
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

const DeleteAssetConfirmModal: React.FC<DeleteAssetConfirmModalProps> = ({
  targets,
  deleting,
  onCancel,
  onConfirm,
}) => {
  if (targets.length === 0) return null;
  const isBatch = targets.length > 1;
  const single = targets[0];

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-asset-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h3 id="delete-asset-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
                {isBatch ? `Hapus ${targets.length} Data Aset BMD?` : 'Hapus Data Aset BMD?'}
              </h3>
              <p className="text-xs text-slate-500">
                Data aset yang dihapus akan hilang permanen dari daftar inventaris Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs space-y-1.5 max-h-48 overflow-y-auto">
          {isBatch ? (
            <ul className="space-y-1.5">
              {targets.slice(0, 8).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 truncate">{item.nama}</span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">{item.nibar}</span>
                </li>
              ))}
              {targets.length > 8 && (
                <li className="text-[11px] text-slate-500 italic">
                  ...dan {targets.length - 8} aset lainnya.
                </li>
              )}
            </ul>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-500 shrink-0">Nama Aset</span>
                <span className="font-semibold text-slate-900 text-right">{single.nama}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">NIBAR e-BMD</span>
                <span className="font-mono text-slate-800">{single.nibar}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Kategori / Stok</span>
                <span className="text-slate-800">
                  {single.kategori} &middot; {single.jumlahTotal} unit
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleting ? 'Menghapus...' : isBatch ? `Ya, Hapus ${targets.length} Aset` : 'Ya, Hapus Aset'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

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
  excelSchema?: AssetExcelSchemaConfig | null;
  onAssetsChanged: () => void;
}

export const AssetsCatalogView: React.FC<AssetsCatalogViewProps> = ({
  user,
  assets,
  excelSchema,
  onAssetsChanged,
}) => {
  const canManageAssets =
    user.role === 'admin' || user.trueRole === 'admin' || user.role === 'pengurus_barang';
  const [seedingSample, setSeedingSample] = useState(false);
  const [submittingAsset, setSubmittingAsset] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | AssetBorrowScope>('ALL');
  const [updatingScopeId, setUpdatingScopeId] = useState<string | null>(null);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<AssetItem[]>([]);
  const [deletingAssets, setDeletingAssets] = useState(false);
  const [viewExcelColumns, setViewExcelColumns] = useState(true);
  const [resettingFormat, setResettingFormat] = useState(false);
  const [newCustomFields, setNewCustomFields] = useState<Record<string, string>>({});
  const [newAsset, setNewAsset] = useState({
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: 1,
    kondisiDefault: 'Baik' as 'Baik' | 'Kurang Baik',
    kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
    lokasiPenyimpanan: 'Gedung Depo Arsip',
    aksesPeminjaman: 'keduanya' as AssetBorrowScope,
  });

  useEffect(() => {
    const validIds = new Set(assets.map((a) => a.id));
    setSelectedAssetIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [assets]);

  useEffect(() => {
    if (excelSchema && excelSchema.columns.length > 0) {
      setViewExcelColumns(true);
    }
  }, [excelSchema?.fileName, excelSchema?.sheetName, excelSchema?.columns.length]);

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

  const handleChangeAssetScope = async (asset: AssetItem, nextScope: AssetBorrowScope) => {
    setErr('');
    setMsg('');
    setUpdatingScopeId(asset.id);
    try {
      await updateAssetAccessScopeAdmin(asset.id, nextScope);
      setMsg(`Akses peminjaman "${asset.nama}" diubah menjadi ${ASSET_BORROW_SCOPE_LABELS[nextScope]}.`);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui akses peminjaman aset.');
    } finally {
      setUpdatingScopeId(null);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setSubmittingAsset(true);
    try {
      const customFields = buildCustomFieldsForManualAsset(newAsset, newCustomFields, excelSchema);
      await createAssetAdmin({
        ...newAsset,
        ...(customFields ? { customFields } : {}),
      });
      setNewAsset({
        nama: '',
        spesifikasi: '',
        nibar: '',
        jumlahTotal: 1,
        kondisiDefault: 'Baik',
        kategori: mergedCategoryOptions[0] || JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
        lokasiPenyimpanan: 'Gedung Depo Arsip',
        aksesPeminjaman: 'keduanya',
      });
      setNewCustomFields({});
      setMsg('Aset BMD baru berhasil ditambahkan ke inventaris Firestore.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menambahkan aset baru.');
    } finally {
      setSubmittingAsset(false);
    }
  };

  const handleResetExcelSchema = async () => {
    setErr('');
    setMsg('');
    setResettingFormat(true);
    try {
      await clearAssetExcelSchema();
      setMsg('Format tampilan tabel aset dikembalikan ke format bawaan aplikasi.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mereset format tabel Excel.');
    } finally {
      setResettingFormat(false);
    }
  };

  const handleConfirmDeleteAssets = async () => {
    if (deleteTargets.length === 0) return;
    setErr('');
    setMsg('');
    setDeletingAssets(true);
    try {
      if (deleteTargets.length === 1) {
        const target = deleteTargets[0];
        await deleteAssetAdmin(target.id);
        setSelectedAssetIds((prev) => prev.filter((id) => id !== target.id));
        setMsg(`Aset "${target.nama}" berhasil dihapus dari inventaris Firestore.`);
      } else {
        const ids = deleteTargets.map((t) => t.id);
        const count = await deleteAssetsBatchAdmin(ids);
        const removedSet = new Set(ids);
        setSelectedAssetIds((prev) => prev.filter((id) => !removedSet.has(id)));
        setMsg(`${count} data aset BMD berhasil dihapus dari inventaris Firestore.`);
      }
      setDeleteTargets([]);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menghapus data aset dari Firestore.');
      setDeleteTargets([]);
    } finally {
      setDeletingAssets(false);
    }
  };

  const mergedCategoryOptions = Array.from(
    new Set([...assets.map((a) => a.kategori).filter(Boolean), ...JENIS_FASILITAS_LIST])
  );
  const dynamicExcelCols = getExcelDisplayColumns(excelSchema);
  const useDynamicExcelCols = Boolean(excelSchema && dynamicExcelCols.length > 0 && viewExcelColumns);
  const extraManualCols = getExtraUnmappedColumns(excelSchema);

  const qSearch = assetSearch.trim().toLowerCase();
  const filteredCatalogAssets = assets.filter((a) => {
    const scope = normalizeAssetBorrowScope(a.aksesPeminjaman);
    if (scopeFilter !== 'ALL' && scope !== scopeFilter) return false;
    if (categoryFilter !== 'ALL' && a.kategori !== categoryFilter) return false;
    if (!qSearch) return true;
    const customBlob = Object.values(a.customFields || {}).join(' ');
    return `${a.nama} ${a.spesifikasi} ${a.nibar} ${a.kategori} ${a.lokasiPenyimpanan} ${customBlob}`
      .toLowerCase()
      .includes(qSearch);
  });

  const allVisibleSelected =
    filteredCatalogAssets.length > 0 && filteredCatalogAssets.every((a) => selectedAssetIds.includes(a.id));

  const toggleSelectVisibleCatalogAssets = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredCatalogAssets.map((a) => a.id));
      setSelectedAssetIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedAssetIds, ...filteredCatalogAssets.map((a) => a.id)]);
      setSelectedAssetIds(Array.from(merged));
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
        {canManageAssets && (
          <AssetExcelUploadPanel
            assets={assets}
            excelSchema={excelSchema}
            onImported={(summaryMsg) => {
              setMsg(summaryMsg);
              onAssetsChanged();
            }}
            onError={(errorMsg) => setErr(errorMsg)}
          />
        )}

        {excelSchema && excelSchema.columns.length > 0 && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0F294A]">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>
                Format tabel mengikuti Excel: <strong>{excelSchema.fileName}</strong> (Sheet{' '}
                <strong>{excelSchema.sheetName}</strong>, {excelSchema.columns.length} kolom)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewExcelColumns((prev) => !prev)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-blue-300 text-[#0F294A] hover:bg-blue-100 rounded cursor-pointer"
              >
                {viewExcelColumns ? 'Lihat Mode Ringkas' : `Lihat Kolom Excel (${dynamicExcelCols.length})`}
              </button>
              {canManageAssets && (
                <button
                  type="button"
                  disabled={resettingFormat}
                  onClick={() => void handleResetExcelSchema()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{resettingFormat ? 'Mereset...' : 'Reset Format Default'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {assets.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="relative sm:col-span-5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Cari nama aset, spesifikasi, NIBAR, atau lokasi..."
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
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value as 'ALL' | AssetBorrowScope)}
                aria-label="Filter akses peminjaman aset"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="ALL">Semua Akses Peminjaman</option>
                <option value="internal">Khusus Internal Instansi</option>
                <option value="eksternal">Khusus Luar Instansi</option>
                <option value="keduanya">Internal &amp; Luar Instansi</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter kategori aset"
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

        {canManageAssets && selectedAssetIds.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-red-900">
              {selectedAssetIds.length} aset dipilih untuk tindakan massal.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedAssetIds([])}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer"
              >
                Batal Pilih
              </button>
              <button
                type="button"
                onClick={() => {
                  const targets = assets.filter((a) => selectedAssetIds.includes(a.id));
                  if (targets.length > 0) setDeleteTargets(targets);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedAssetIds.length})</span>
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                {canManageAssets && (
                  <th className="py-2.5 px-3 w-9 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectVisibleCatalogAssets}
                      aria-label="Pilih semua aset yang ditampilkan"
                      className="rounded border-slate-300 cursor-pointer"
                    />
                  </th>
                )}
                {useDynamicExcelCols ? (
                  dynamicExcelCols.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))
                ) : (
                  <>
                    <th className="py-2.5 px-3 font-semibold">Nama &amp; Spesifikasi Aset</th>
                    <th className="py-2.5 px-3 font-semibold">NIBAR e-BMD</th>
                    <th className="py-2.5 px-3 font-semibold">Stok</th>
                    <th className="py-2.5 px-3 font-semibold">Lokasi Penyimpanan</th>
                  </>
                )}
                <th className="py-2.5 px-3 font-semibold">Akses Peminjaman</th>
                <th className="py-2.5 px-3 font-semibold text-right">Status &amp; Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assets.length === 0 ? (
                <tr>
                  <td
                    colSpan={(useDynamicExcelCols ? dynamicExcelCols.length : 4) + (canManageAssets ? 3 : 2)}
                    className="py-8 text-center text-slate-500"
                  >
                    Belum ada data aset di Firestore. Klik tombol{' '}
                    <strong>&ldquo;Muat 10 Contoh Data Aset BMD (Percobaan)&rdquo;</strong> atau unggah file Excel di
                    atas.
                  </td>
                </tr>
              ) : filteredCatalogAssets.length === 0 ? (
                <tr>
                  <td
                    colSpan={(useDynamicExcelCols ? dynamicExcelCols.length : 4) + (canManageAssets ? 3 : 2)}
                    className="py-8 text-center text-slate-500"
                  >
                    Tidak ada aset yang sesuai dengan filter atau pencarian.
                  </td>
                </tr>
              ) : (
                filteredCatalogAssets.map((a) => {
                  const scope = normalizeAssetBorrowScope(a.aksesPeminjaman);
                  const isChecked = selectedAssetIds.includes(a.id);
                  return (
                    <tr key={a.id} className={isChecked ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}>
                      {canManageAssets && (
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedAssetIds((prev) =>
                                prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                              )
                            }
                            aria-label={`Pilih aset ${a.nama}`}
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </td>
                      )}
                      {useDynamicExcelCols && excelSchema ? (
                        dynamicExcelCols.map((col, colIdx) => {
                          const isNameCol = col === excelSchema.mapping.nama || (!excelSchema.mapping.nama && colIdx === 0);
                          const isCodeCol = col === excelSchema.mapping.nibar;
                          const isQtyCol = col === excelSchema.mapping.jumlahTotal;
                          return (
                            <td
                              key={col}
                              className={`py-2.5 px-3 ${
                                isNameCol
                                  ? 'font-semibold text-slate-900 min-w-[180px]'
                                  : isCodeCol
                                    ? 'font-mono text-slate-700 whitespace-nowrap'
                                    : isQtyCol
                                      ? 'tabular-nums whitespace-nowrap'
                                      : 'text-slate-700 max-w-[240px]'
                              }`}
                            >
                              {getAssetCellValue(a, col, excelSchema)}
                            </td>
                          );
                        })
                      ) : (
                        <>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{a.nama}</div>
                            <div className="text-slate-500">
                              [{a.kategori}]{a.spesifikasi ? ` ${a.spesifikasi}` : ''} ({a.kondisiDefault})
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{a.nibar}</td>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{a.jumlahTotal} unit</td>
                          <td className="py-2.5 px-3 text-slate-700">{a.lokasiPenyimpanan}</td>
                        </>
                      )}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {canManageAssets ? (
                          <select
                            value={scope}
                            disabled={updatingScopeId === a.id}
                            aria-label={`Ubah akses peminjaman ${a.nama}`}
                            onChange={(e) => void handleChangeAssetScope(a, e.target.value as AssetBorrowScope)}
                            className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded disabled:opacity-60"
                          >
                            <option value="internal">Internal Instansi</option>
                            <option value="eksternal">Luar Instansi</option>
                            <option value="keduanya">Internal &amp; Luar Instansi</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded ${
                              scope === 'internal'
                                ? 'bg-slate-100 text-slate-800'
                                : scope === 'eksternal'
                                  ? 'bg-blue-50 text-blue-800'
                                  : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {ASSET_BORROW_SCOPE_LABELS[scope]}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {canManageAssets ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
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
                            <button
                              type="button"
                              onClick={() => setDeleteTargets([a])}
                              title={`Hapus aset ${a.nama}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>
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
                  );
                })
              )}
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
                placeholder={excelSchema?.mapping.nama || 'Nama Aset / Fasilitas'}
                value={newAsset.nama}
                onChange={(e) => setNewAsset({ ...newAsset, nama: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                placeholder={excelSchema?.mapping.spesifikasi || 'Spesifikasi / Merk (opsional)'}
                value={newAsset.spesifikasi}
                onChange={(e) => setNewAsset({ ...newAsset, spesifikasi: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <input
                type="text"
                placeholder={excelSchema?.mapping.nibar || 'NIBAR / Kode Barang (isi "-" jika kosong)'}
                value={newAsset.nibar}
                onChange={(e) => setNewAsset({ ...newAsset, nibar: e.target.value })}
                className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
              />
              <div>
                <input
                  type="text"
                  list="catalog-kategori-options"
                  placeholder={excelSchema?.mapping.kategori || 'Kategori Aset'}
                  value={newAsset.kategori}
                  onChange={(e) => setNewAsset({ ...newAsset, kategori: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded"
                />
                <datalist id="catalog-kategori-options">
                  {mergedCategoryOptions.map((kat) => (
                    <option key={kat} value={kat} />
                  ))}
                </datalist>
              </div>
              <input
                type="number"
                min={1}
                max={100000}
                required
                placeholder={excelSchema?.mapping.jumlahTotal || 'Jumlah Total'}
                value={newAsset.jumlahTotal}
                onChange={(e) => setNewAsset({ ...newAsset, jumlahTotal: Math.max(1, Number(e.target.value || 1)) })}
                className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
              />
              <input
                type="text"
                placeholder={excelSchema?.mapping.lokasiPenyimpanan || 'Lokasi Penyimpanan'}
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
              <select
                value={newAsset.aksesPeminjaman}
                onChange={(e) => setNewAsset({ ...newAsset, aksesPeminjaman: e.target.value as AssetBorrowScope })}
                aria-label="Akses Peminjaman Aset"
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              >
                <option value="internal">Akses: Internal Instansi</option>
                <option value="eksternal">Akses: Luar Instansi</option>
                <option value="keduanya">Akses: Internal &amp; Luar Instansi</option>
              </select>
              {extraManualCols.map((col) => (
                <input
                  key={col}
                  type="text"
                  placeholder={`${col} (opsional)`}
                  value={newCustomFields[col] || ''}
                  onChange={(e) => setNewCustomFields((prev) => ({ ...prev, [col]: e.target.value }))}
                  className="px-3 py-2 bg-white border border-slate-300 rounded"
                />
              ))}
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

      <DeleteAssetConfirmModal
        targets={deleteTargets}
        deleting={deletingAssets}
        onCancel={() => !deletingAssets && setDeleteTargets([])}
        onConfirm={() => void handleConfirmDeleteAssets()}
      />
    </div>
  );
};

interface AdminPanelViewProps {
  user: AuthUser;
  assets: AssetItem[];
  excelSchema?: AssetExcelSchemaConfig | null;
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
  excelSchema,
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

  const [adminScopeFilter, setAdminScopeFilter] = useState<'ALL' | AssetBorrowScope>('ALL');
  const [updatingAdminScopeId, setUpdatingAdminScopeId] = useState<string | null>(null);
  const [selectedAdminAssetIds, setSelectedAdminAssetIds] = useState<string[]>([]);
  const [adminDeleteTargets, setAdminDeleteTargets] = useState<AssetItem[]>([]);
  const [deletingAdminAssets, setDeletingAdminAssets] = useState(false);
  const [viewAdminExcelCols, setViewAdminExcelCols] = useState(true);
  const [resettingAdminFormat, setResettingAdminFormat] = useState(false);
  const [newAdminCustomFields, setNewAdminCustomFields] = useState<Record<string, string>>({});
  const [newAsset, setNewAsset] = useState({
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: 1,
    kondisiDefault: 'Baik' as 'Baik' | 'Kurang Baik',
    kategori: JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
    lokasiPenyimpanan: 'Gedung Depo Arsip',
    aksesPeminjaman: 'keduanya' as AssetBorrowScope,
  });

  useEffect(() => {
    const validIds = new Set(assets.map((a) => a.id));
    setSelectedAdminAssetIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [assets]);

  useEffect(() => {
    if (excelSchema && excelSchema.columns.length > 0) {
      setViewAdminExcelCols(true);
    }
  }, [excelSchema?.fileName, excelSchema?.sheetName, excelSchema?.columns.length]);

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

  const adminMergedCategoryOptions = Array.from(
    new Set([...assets.map((a) => a.kategori).filter(Boolean), ...JENIS_FASILITAS_LIST])
  );
  const adminDynamicExcelCols = getExcelDisplayColumns(excelSchema);
  const useAdminDynamicExcelCols = Boolean(excelSchema && adminDynamicExcelCols.length > 0 && viewAdminExcelCols);
  const adminExtraManualCols = getExtraUnmappedColumns(excelSchema);

  const handleResetAdminExcelSchema = async () => {
    setErr('');
    setMsg('');
    setResettingAdminFormat(true);
    try {
      await clearAssetExcelSchema();
      setMsg('Format tampilan tabel aset dikembalikan ke format bawaan aplikasi.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mereset format tabel Excel.');
    } finally {
      setResettingAdminFormat(false);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const customFields = buildCustomFieldsForManualAsset(newAsset, newAdminCustomFields, excelSchema);
      await createAssetAdmin({
        ...newAsset,
        ...(customFields ? { customFields } : {}),
      });
      setNewAsset({
        nama: '',
        spesifikasi: '',
        nibar: '',
        jumlahTotal: 1,
        kondisiDefault: 'Baik',
        kategori: adminMergedCategoryOptions[0] || JENIS_FASILITAS_LIST[0] || 'Fasilitas lainnya',
        lokasiPenyimpanan: 'Gedung Depo Arsip',
        aksesPeminjaman: 'keduanya',
      });
      setNewAdminCustomFields({});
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

  const handleChangeAdminAssetScope = async (asset: AssetItem, nextScope: AssetBorrowScope) => {
    setErr('');
    setMsg('');
    setUpdatingAdminScopeId(asset.id);
    try {
      await updateAssetAccessScopeAdmin(asset.id, nextScope);
      setMsg(`Akses peminjaman "${asset.nama}" diubah menjadi ${ASSET_BORROW_SCOPE_LABELS[nextScope]}.`);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui akses peminjaman aset.');
    } finally {
      setUpdatingAdminScopeId(null);
    }
  };

  const handleConfirmAdminDeleteAssets = async () => {
    if (adminDeleteTargets.length === 0) return;
    setErr('');
    setMsg('');
    setDeletingAdminAssets(true);
    try {
      if (adminDeleteTargets.length === 1) {
        const target = adminDeleteTargets[0];
        await deleteAssetAdmin(target.id);
        setSelectedAdminAssetIds((prev) => prev.filter((id) => id !== target.id));
        setMsg(`Aset "${target.nama}" berhasil dihapus dari Firestore.`);
      } else {
        const ids = adminDeleteTargets.map((t) => t.id);
        const count = await deleteAssetsBatchAdmin(ids);
        const removedSet = new Set(ids);
        setSelectedAdminAssetIds((prev) => prev.filter((id) => !removedSet.has(id)));
        setMsg(`${count} data aset BMD berhasil dihapus dari Firestore.`);
      }
      setAdminDeleteTargets([]);
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menghapus data aset dari Firestore.');
      setAdminDeleteTargets([]);
    } finally {
      setDeletingAdminAssets(false);
    }
  };

  const visibleAdminAssets = assets.filter((a) =>
    adminScopeFilter === 'ALL' ? true : normalizeAssetBorrowScope(a.aksesPeminjaman) === adminScopeFilter
  );

  const allAdminVisibleSelected =
    visibleAdminAssets.length > 0 && visibleAdminAssets.every((a) => selectedAdminAssetIds.includes(a.id));

  const toggleSelectAdminVisibleAssets = () => {
    if (allAdminVisibleSelected) {
      const visibleIds = new Set(visibleAdminAssets.map((a) => a.id));
      setSelectedAdminAssetIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set([...selectedAdminAssetIds, ...visibleAdminAssets.map((a) => a.id)]);
      setSelectedAdminAssetIds(Array.from(merged));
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
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={adminScopeFilter}
              onChange={(e) => setAdminScopeFilter(e.target.value as 'ALL' | AssetBorrowScope)}
              aria-label="Filter akses peminjaman aset admin"
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="ALL">Semua Akses Peminjaman</option>
              <option value="internal">Khusus Internal Instansi</option>
              <option value="eksternal">Khusus Luar Instansi</option>
              <option value="keduanya">Internal &amp; Luar Instansi</option>
            </select>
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
        </div>

        <AssetExcelUploadPanel
          assets={assets}
          excelSchema={excelSchema}
          onImported={(summaryMsg) => {
            setMsg(summaryMsg);
            onAssetsChanged();
          }}
          onError={(errorMsg) => setErr(errorMsg)}
        />

        {excelSchema && excelSchema.columns.length > 0 && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0F294A]">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>
                Format tabel mengikuti Excel: <strong>{excelSchema.fileName}</strong> (Sheet{' '}
                <strong>{excelSchema.sheetName}</strong>, {excelSchema.columns.length} kolom)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewAdminExcelCols((prev) => !prev)}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-blue-300 text-[#0F294A] hover:bg-blue-100 rounded cursor-pointer"
              >
                {viewAdminExcelCols ? 'Lihat Mode Ringkas' : `Lihat Kolom Excel (${adminDynamicExcelCols.length})`}
              </button>
              <button
                type="button"
                disabled={resettingAdminFormat}
                onClick={() => void handleResetAdminExcelSchema()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{resettingAdminFormat ? 'Mereset...' : 'Reset Format Default'}</span>
              </button>
            </div>
          </div>
        )}

        {selectedAdminAssetIds.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-red-900">
              {selectedAdminAssetIds.length} aset dipilih untuk dihapus.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedAdminAssetIds([])}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer"
              >
                Batal Pilih
              </button>
              <button
                type="button"
                onClick={() => {
                  const targets = assets.filter((a) => selectedAdminAssetIds.includes(a.id));
                  if (targets.length > 0) setAdminDeleteTargets(targets);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedAdminAssetIds.length})</span>
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 w-9 text-center">
                  <input
                    type="checkbox"
                    checked={allAdminVisibleSelected}
                    onChange={toggleSelectAdminVisibleAssets}
                    aria-label="Pilih semua aset yang ditampilkan"
                    className="rounded border-slate-300 cursor-pointer"
                  />
                </th>
                {useAdminDynamicExcelCols ? (
                  adminDynamicExcelCols.map((col) => (
                    <th key={col} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))
                ) : (
                  <>
                    <th className="py-2.5 px-3 font-semibold">Nama &amp; Spesifikasi</th>
                    <th className="py-2.5 px-3 font-semibold">NIBAR e-BMD</th>
                    <th className="py-2.5 px-3 font-semibold">Stok</th>
                    <th className="py-2.5 px-3 font-semibold">Lokasi Simpan</th>
                  </>
                )}
                <th className="py-2.5 px-3 font-semibold">Akses Peminjaman</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ketersediaan &amp; Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleAdminAssets.length === 0 ? (
                <tr>
                  <td colSpan={(useAdminDynamicExcelCols ? adminDynamicExcelCols.length : 4) + 3} className="py-6 text-center text-slate-500">
                    {assets.length === 0
                      ? 'Belum ada aset BMD di Firestore. Unggah file Excel di atas atau tambahkan aset baru di bawah.'
                      : 'Tidak ada aset pada filter akses peminjaman yang dipilih.'}
                  </td>
                </tr>
              ) : (
                visibleAdminAssets.map((a) => {
                  const scope = normalizeAssetBorrowScope(a.aksesPeminjaman);
                  const isChecked = selectedAdminAssetIds.includes(a.id);
                  return (
                    <tr key={a.id} className={isChecked ? 'bg-red-50/40' : ''}>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedAdminAssetIds((prev) =>
                              prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                            )
                          }
                          aria-label={`Pilih aset ${a.nama}`}
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </td>
                      {useAdminDynamicExcelCols && excelSchema ? (
                        adminDynamicExcelCols.map((col, colIdx) => {
                          const isNameCol = col === excelSchema.mapping.nama || (!excelSchema.mapping.nama && colIdx === 0);
                          const isCodeCol = col === excelSchema.mapping.nibar;
                          const isQtyCol = col === excelSchema.mapping.jumlahTotal;
                          return (
                            <td
                              key={col}
                              className={`py-2.5 px-3 ${
                                isNameCol
                                  ? 'font-semibold text-slate-900 min-w-[180px]'
                                  : isCodeCol
                                    ? 'font-mono text-slate-700 whitespace-nowrap'
                                    : isQtyCol
                                      ? 'tabular-nums whitespace-nowrap'
                                      : 'text-slate-700 max-w-[240px]'
                              }`}
                            >
                              {getAssetCellValue(a, col, excelSchema)}
                            </td>
                          );
                        })
                      ) : (
                        <>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{a.nama}</div>
                            <div className="text-slate-500">
                              [{a.kategori}]{a.spesifikasi ? ` ${a.spesifikasi}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{a.nibar}</td>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{a.jumlahTotal} unit</td>
                          <td className="py-2.5 px-3 text-slate-700">{a.lokasiPenyimpanan}</td>
                        </>
                      )}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          value={scope}
                          disabled={updatingAdminScopeId === a.id}
                          aria-label={`Ubah akses peminjaman ${a.nama}`}
                          onChange={(e) => void handleChangeAdminAssetScope(a, e.target.value as AssetBorrowScope)}
                          className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded disabled:opacity-60"
                        >
                          <option value="internal">Internal Instansi</option>
                          <option value="eksternal">Luar Instansi</option>
                          <option value="keduanya">Internal &amp; Luar Instansi</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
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
                          <button
                            type="button"
                            onClick={() => setAdminDeleteTargets([a])}
                            title={`Hapus aset ${a.nama}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
              placeholder={excelSchema?.mapping.nama || 'Nama Aset / Fasilitas'}
              value={newAsset.nama}
              onChange={(e) => setNewAsset({ ...newAsset, nama: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              placeholder={excelSchema?.mapping.spesifikasi || 'Spesifikasi / Merk (opsional)'}
              value={newAsset.spesifikasi}
              onChange={(e) => setNewAsset({ ...newAsset, spesifikasi: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              placeholder={excelSchema?.mapping.nibar || 'NIBAR / Kode Barang (isi "-" jika kosong)'}
              value={newAsset.nibar}
              onChange={(e) => setNewAsset({ ...newAsset, nibar: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <div>
              <input
                type="text"
                list="admin-kategori-options"
                placeholder={excelSchema?.mapping.kategori || 'Kategori Aset'}
                value={newAsset.kategori}
                onChange={(e) => setNewAsset({ ...newAsset, kategori: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded"
              />
              <datalist id="admin-kategori-options">
                {adminMergedCategoryOptions.map((kat) => (
                  <option key={kat} value={kat} />
                ))}
              </datalist>
            </div>
            <input
              type="number"
              min={1}
              max={100000}
              required
              placeholder={excelSchema?.mapping.jumlahTotal || 'Jumlah Total'}
              value={newAsset.jumlahTotal}
              onChange={(e) => setNewAsset({ ...newAsset, jumlahTotal: Math.max(1, Number(e.target.value || 1)) })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <input
              type="text"
              placeholder={excelSchema?.mapping.lokasiPenyimpanan || 'Lokasi Penyimpanan'}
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
            <select
              value={newAsset.aksesPeminjaman}
              onChange={(e) => setNewAsset({ ...newAsset, aksesPeminjaman: e.target.value as AssetBorrowScope })}
              aria-label="Akses Peminjaman Aset"
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            >
              <option value="internal">Akses: Internal Instansi</option>
              <option value="eksternal">Akses: Luar Instansi</option>
              <option value="keduanya">Akses: Internal &amp; Luar Instansi</option>
            </select>
            {adminExtraManualCols.map((col) => (
              <input
                key={col}
                type="text"
                placeholder={`${col} (opsional)`}
                value={newAdminCustomFields[col] || ''}
                onChange={(e) => setNewAdminCustomFields((prev) => ({ ...prev, [col]: e.target.value }))}
                className="px-3 py-2 bg-white border border-slate-300 rounded"
              />
            ))}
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

      <DeleteAssetConfirmModal
        targets={adminDeleteTargets}
        deleting={deletingAdminAssets}
        onCancel={() => !deletingAdminAssets && setAdminDeleteTargets([])}
        onConfirm={() => void handleConfirmAdminDeleteAssets()}
      />
    </div>
  );
};
