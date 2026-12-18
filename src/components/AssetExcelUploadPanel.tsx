import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { ASSET_BORROW_SCOPE_LABELS } from '../constants/officialData';
import { importAssetsExcelBatchAdmin, saveAssetExcelSchema } from '../services/firestoreService';
import type {
  AssetBorrowScope,
  AssetExcelColumnMapping,
  AssetExcelSchemaConfig,
  AssetItem,
} from '../types';
import {
  buildAssetsFromSheetInspection,
  downloadAssetExcelTemplate,
  exportAssetsToExcel,
  inspectAssetExcelWorkbook,
  suggestColumnMapping,
  type InspectedExcelWorkbook,
  type ParsedAssetExcelRow,
} from '../utils/assetExcel';

interface AssetExcelUploadPanelProps {
  assets: AssetItem[];
  excelSchema?: AssetExcelSchemaConfig | null;
  onImported: (message: string) => void;
  onError: (message: string) => void;
}

const MAPPING_FIELDS: Array<{ key: keyof AssetExcelColumnMapping; label: string; required?: boolean }> = [
  { key: 'nama', label: 'Nama Aset / Barang *', required: true },
  { key: 'spesifikasi', label: 'Spesifikasi / Merk / Tipe' },
  { key: 'nibar', label: 'NIBAR / Kode Barang / Register' },
  { key: 'jumlahTotal', label: 'Jumlah / Stok / Volume' },
  { key: 'kondisiDefault', label: 'Kondisi Barang' },
  { key: 'kategori', label: 'Kategori / Kelompok / Jenis' },
  { key: 'lokasiPenyimpanan', label: 'Lokasi / Ruangan / Penempatan' },
  { key: 'aksesPeminjaman', label: 'Akses Peminjaman' },
  { key: 'tersedia', label: 'Status Tersedia / Aktif' },
];

export const AssetExcelUploadPanel: React.FC<AssetExcelUploadPanelProps> = ({
  assets,
  excelSchema,
  onImported,
  onError,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);

  const [inspected, setInspected] = useState<InspectedExcelWorkbook | null>(null);
  const [selectedSheetName, setSelectedSheetName] = useState('');
  const [headerRowIndex, setHeaderRowIndex] = useState(1);
  const [mappingOverride, setMappingOverride] = useState<AssetExcelColumnMapping | null>(null);
  const [showMappingEditor, setShowMappingEditor] = useState(false);

  const [duplicateMode, setDuplicateMode] = useState<'replace_all' | 'upsert' | 'skip_duplicates'>(
    assets.length <= 10 ? 'replace_all' : 'upsert'
  );
  const [batchScopeOverride, setBatchScopeOverride] = useState<'' | AssetBorrowScope>('');
  const [rowScopeOverrides, setRowScopeOverrides] = useState<Record<number, AssetBorrowScope>>({});

  const activeSheet = useMemo(() => {
    if (!inspected) return null;
    return inspected.sheets.find((s) => s.sheetName === selectedSheetName) || inspected.sheets[0] || null;
  }, [inspected, selectedSheetName]);

  const parsedResult = useMemo(() => {
    if (!activeSheet) return null;
    return buildAssetsFromSheetInspection(activeSheet, headerRowIndex, mappingOverride || undefined);
  }, [activeSheet, headerRowIndex, mappingOverride]);

  const effectivePreviewRows: ParsedAssetExcelRow[] = useMemo(() => {
    if (!parsedResult) return [];
    return parsedResult.validRows.map((row, idx) => {
      const scope = rowScopeOverrides[idx] || batchScopeOverride || row.data.aksesPeminjaman || 'keduanya';
      return {
        ...row,
        data: {
          ...row.data,
          aksesPeminjaman: scope,
        },
      };
    });
  }, [parsedResult, rowScopeOverrides, batchScopeOverride]);

  const handleFileChange = async (file: File | undefined | null) => {
    if (!file) return;
    onError('');
    setParsing(true);
    try {
      const wb = await inspectAssetExcelWorkbook(file);
      const firstSheet = wb.sheets.find((s) => s.sheetName === wb.defaultSheetName) || wb.sheets[0];
      setInspected(wb);
      setSelectedSheetName(firstSheet.sheetName);
      setHeaderRowIndex(firstSheet.detectedHeaderRowIndex);
      setMappingOverride(null);
      setRowScopeOverrides({});
      setBatchScopeOverride('');
      setShowMappingEditor(false);
    } catch (err) {
      setInspected(null);
      onError(err instanceof Error ? err.message : 'Gagal membaca file Excel.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!inspected) return;
    const sheet = inspected.sheets.find((s) => s.sheetName === sheetName);
    if (!sheet) return;
    setSelectedSheetName(sheet.sheetName);
    setHeaderRowIndex(sheet.detectedHeaderRowIndex);
    setMappingOverride(null);
    setRowScopeOverrides({});
  };

  const handleHeaderRowChange = (nextRow: number) => {
    if (!activeSheet) return;
    const safeRow = Math.max(1, Math.min(activeSheet.totalRows, nextRow));
    setHeaderRowIndex(safeRow);
    setMappingOverride(null);
    setRowScopeOverrides({});
  };

  const handleMappingFieldChange = (field: keyof AssetExcelColumnMapping, colName: string) => {
    const base = mappingOverride || parsedResult?.mapping || suggestColumnMapping(parsedResult?.columns || []);
    setMappingOverride({
      ...base,
      [field]: colName,
    });
  };

  const handleUpdateRowScope = (idx: number, scope: AssetBorrowScope) => {
    setRowScopeOverrides((prev) => ({ ...prev, [idx]: scope }));
  };

  const handleApplyScopeToAll = (scope: '' | AssetBorrowScope) => {
    setBatchScopeOverride(scope);
    setRowScopeOverrides({});
  };

  const handleClearPreview = () => {
    setInspected(null);
    setSelectedSheetName('');
    setMappingOverride(null);
    setRowScopeOverrides({});
    setBatchScopeOverride('');
    setShowMappingEditor(false);
  };

  const handleConfirmImport = async () => {
    if (!inspected || !parsedResult || effectivePreviewRows.length === 0) return;
    onError('');
    setImporting(true);
    try {
      const payload = effectivePreviewRows.map((r) => r.data);
      const res = await importAssetsExcelBatchAdmin(payload, assets, duplicateMode);
      await saveAssetExcelSchema({
        fileName: inspected.fileName,
        sheetName: parsedResult.sheetName,
        headerRowIndex: parsedResult.headerRowIndex,
        columns: parsedResult.columns,
        mapping: parsedResult.mapping,
      });
      const fileLabel = inspected.fileName;
      const colCount = parsedResult.columns.length;
      handleClearPreview();
      onImported(
        `Format & data dari "${fileLabel}" (${colCount} kolom Excel) berhasil diterapkan: ${res.created} aset ditambahkan, ${res.updated} diperbarui${res.deleted > 0 ? `, ${res.deleted} data lama diganti` : ''}${res.skipped > 0 ? `, ${res.skipped} dilewati` : ''}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal menyimpan data aset hasil impor Excel.');
    } finally {
      setImporting(false);
    }
  };

  const previewColumns = parsedResult?.columns || [];

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4" />
            <span>Upload &amp; Sesuaikan Format Data Aset Excel (.xlsx / .xls / .csv)</span>
          </h4>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Unggah file Excel format Anda sendiri (e-BMD, KIB, atau daftar inventaris SKPD). Sistem otomatis mendeteksi
            sheet, baris header, serta mempertahankan seluruh kolom asli Excel pada aplikasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={downloadAssetExcelTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F294A] bg-white hover:bg-slate-100 border border-slate-300 rounded cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Template</span>
          </button>

          {assets.length > 0 && (
            <button
              type="button"
              onClick={() => exportAssetsToExcel(assets, excelSchema)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel ({assets.length})</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing || importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{parsing ? 'Membaca File...' : 'Upload File Excel Anda'}</span>
          </button>
        </div>
      </div>

      {inspected && activeSheet && parsedResult && (
        <div className="bg-white border border-slate-200 rounded-md p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                File <strong>{inspected.fileName}</strong> &mdash; <strong>{previewColumns.length} kolom</strong>{' '}
                terdeteksi &middot; <strong>{effectivePreviewRows.length} baris aset</strong> siap diterapkan.
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowMappingEditor((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F294A] hover:underline cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showMappingEditor ? 'Tutup Pemetaan Kolom' : 'Atur Pemetaan Kolom'}</span>
              </button>
              <button
                type="button"
                onClick={handleClearPreview}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </div>

          {/* Sheet, Header Row, Scope & Import Mode Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Lembar Kerja (Sheet)
              </label>
              <select
                value={activeSheet.sheetName}
                onChange={(e) => handleSheetChange(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              >
                {inspected.sheets.map((s) => (
                  <option key={s.sheetName} value={s.sheetName}>
                    {s.sheetName} ({s.totalRows} baris)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Baris Judul Kolom (Header)
              </label>
              <select
                value={headerRowIndex}
                onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              >
                {Array.from({ length: Math.min(25, activeSheet.totalRows) }, (_, i) => i + 1).map((rowNum) => {
                  const previewCells = (activeSheet.matrix[rowNum - 1] || [])
                    .filter(Boolean)
                    .slice(0, 3)
                    .join(' | ');
                  return (
                    <option key={rowNum} value={rowNum}>
                      Baris {rowNum}
                      {previewCells ? `: ${previewCells.slice(0, 42)}` : ' (kosong)'}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Atur Massal Akses Peminjaman
              </label>
              <select
                value={batchScopeOverride}
                onChange={(e) => handleApplyScopeToAll(e.target.value as '' | AssetBorrowScope)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              >
                <option value="">Sesuai file / default (Keduanya)</option>
                <option value="internal">Set Semua: Hanya Internal Instansi</option>
                <option value="eksternal">Set Semua: Hanya Luar Instansi</option>
                <option value="keduanya">Set Semua: Internal &amp; Luar Instansi</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Mode Impor ke Aplikasi
              </label>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as 'replace_all' | 'upsert' | 'skip_duplicates')}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
              >
                <option value="replace_all">Ganti seluruh data aset dengan Excel ini</option>
                <option value="upsert">Perbarui yang cocok &amp; tambah baru</option>
                <option value="skip_duplicates">Tambah baru saja (lewati yang ada)</option>
              </select>
            </div>
          </div>

          {/* Interactive Column Mapping Editor */}
          {showMappingEditor && (
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0F294A]">
                  Pemetaan Kolom Excel ke Kolom Utama Aplikasi
                </p>
                <span className="text-[11px] text-slate-600">
                  Seluruh {previewColumns.length} kolom asli Excel tetap disimpan dan ditampilkan otomatis.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {MAPPING_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">{field.label}</label>
                    <select
                      value={parsedResult.mapping[field.key] || ''}
                      onChange={(e) => handleMappingFieldChange(field.key, e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="">{field.required ? '-- Pilih Kolom --' : '(Tidak dipetakan / Default)'}</option>
                      {previewColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {parsedResult.errors.length > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-950 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>{parsedResult.errors.length} baris dilewati saat membaca Excel:</span>
              </div>
              <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                {parsedResult.errors.slice(0, 5).map((e) => (
                  <li key={e.rowNumber}>
                    Baris {e.rowNumber}: {e.message}
                  </li>
                ))}
                {parsedResult.errors.length > 5 && <li>...dan {parsedResult.errors.length - 5} baris lainnya.</li>}
              </ul>
            </div>
          )}

          {effectivePreviewRows.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded">
              Tidak ada baris aset valid pada baris header yang dipilih. Coba ubah{' '}
              <strong>&ldquo;Baris Judul Kolom (Header)&rdquo;</strong> atau klik{' '}
              <strong>&ldquo;Atur Pemetaan Kolom&rdquo;</strong> di atas.
            </div>
          ) : (
            <div className="max-h-80 overflow-auto border border-slate-200 rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-700 z-10">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold whitespace-nowrap">Baris</th>
                    {previewColumns.slice(0, 8).map((col) => (
                      <th key={col} className="py-2 px-2.5 font-semibold whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                    {previewColumns.length > 8 && (
                      <th className="py-2 px-2.5 font-semibold whitespace-nowrap text-slate-500">
                        +{previewColumns.length - 8} Kolom Lain
                      </th>
                    )}
                    <th className="py-2 px-2.5 font-semibold whitespace-nowrap">Akses Peminjaman</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {effectivePreviewRows.map((row, idx) => {
                    const scope = row.data.aksesPeminjaman || 'keduanya';
                    return (
                      <tr key={`${row.rowNumber}_${idx}`} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5 font-mono text-slate-500 whitespace-nowrap">{row.rowNumber}</td>
                        {previewColumns.slice(0, 8).map((col) => (
                          <td
                            key={col}
                            className={`py-2 px-2.5 max-w-[200px] truncate ${
                              col === parsedResult.mapping.nama ? 'font-semibold text-slate-900' : 'text-slate-700'
                            }`}
                            title={row.rawRecord[col] || ''}
                          >
                            {row.rawRecord[col] || '-'}
                          </td>
                        ))}
                        {previewColumns.length > 8 && (
                          <td className="py-2 px-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                            {previewColumns.slice(8).filter((c) => Boolean(row.rawRecord[c])).length} terisi
                          </td>
                        )}
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <select
                            value={scope}
                            aria-label={`Akses peminjaman baris ${row.rowNumber}`}
                            onChange={(e) => handleUpdateRowScope(idx, e.target.value as AssetBorrowScope)}
                            className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded"
                          >
                            <option value="internal">{ASSET_BORROW_SCOPE_LABELS.internal}</option>
                            <option value="eksternal">{ASSET_BORROW_SCOPE_LABELS.eksternal}</option>
                            <option value="keduanya">{ASSET_BORROW_SCOPE_LABELS.keduanya}</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              {duplicateMode === 'replace_all' && assets.length > 0
                ? `Perhatian: ${assets.length} aset sebelumnya akan digantikan seluruhnya oleh ${effectivePreviewRows.length} aset dari Excel ini.`
                : 'Tampilan tabel aset dan formulir pengajuan akan otomatis menyesuaikan format Excel ini.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={handleClearPreview}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer disabled:opacity-60"
              >
                Batalkan
              </button>
              <button
                type="button"
                disabled={importing || effectivePreviewRows.length === 0}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? 'Menerapkan Format & Data...'
                    : `Terapkan & Impor ${effectivePreviewRows.length} Aset`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
