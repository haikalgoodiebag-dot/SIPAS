import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, FileText, Printer, Save, Search, Send, X } from 'lucide-react';
import {
  ASSET_BORROW_SCOPE_LABELS,
  EXTERNAL_FACILITY_PRESETS,
  formatTanggalIndonesia,
  isAssetAllowedForApplicant,
  normalizeAssetBorrowScope,
  PERNYATAAN_KOMITMEN_F1,
} from '../constants/officialData';
import { createLoanRequest, updateFormulir1 } from '../services/firestoreService';
import { DEFAULT_SAMPLE_ASSETS } from '../services/seedData';
import type {
  AssetExcelSchemaConfig,
  AssetItem,
  AuthUser,
  ExternalApplicantInfo,
  Formulir1Data,
  LoanRequest,
} from '../types';
import { checkScheduleConflictFromLists } from '../utils/slaAndTte';
import { FormPrintPreviewModal, PrintableFormulir1 } from './PrintableForms';
import { SignaturePad } from './SignaturePad';

interface Formulir1ViewProps {
  user: AuthUser;
  assets: AssetItem[];
  excelSchema?: AssetExcelSchemaConfig | null;
  requests: LoanRequest[];
  request?: LoanRequest | null;
  onSaved: (updated: LoanRequest) => void;
  onCancelCreate?: () => void;
  onSeedSampleAssets?: () => Promise<void>;
  seedingAssets?: boolean;
}

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 24 * 3600000);
  d.setHours(8, 30, 0, 0);
  return toDatetimeLocalValue(d.toISOString());
}

function defaultEndLocal(): string {
  const d = new Date(Date.now() + 24 * 3600000);
  d.setHours(15, 30, 0, 0);
  return toDatetimeLocalValue(d.toISOString());
}

export const Formulir1View: React.FC<Formulir1ViewProps> = ({
  user,
  assets,
  excelSchema,
  requests,
  request,
  onSaved,
  onCancelCreate,
  onSeedSampleAssets,
  seedingAssets = false,
}) => {
  const selectableAssets = assets.length > 0 ? assets : DEFAULT_SAMPLE_ASSETS;
  const isNew = !request;
  const canEdit =
    isNew ||
    ((user.role === 'pemohon' || user.role === 'pemohon_eksternal' || user.role === 'admin') &&
      (request.status === 'Diajukan' || request.status === 'Dikembalikan untuk Dilengkapi'));

  const [adminExternalToggle, setAdminExternalToggle] = useState<boolean>(
    Boolean(request?.formulir1.eksternal?.isExternal)
  );
  const isExternalMode =
    user.role === 'pemohon_eksternal' ||
    Boolean(request?.formulir1.eksternal?.isExternal) ||
    (user.role === 'admin' && isNew && adminExternalToggle);

  const [identitas, setIdentitas] = useState({
    nama: request?.formulir1.identitas.nama || (user.role === 'pemohon_eksternal' ? user.nama : ''),
    nip: request?.formulir1.identitas.nip || (user.role === 'pemohon_eksternal' ? '-' : ''),
    jabatan: request?.formulir1.identitas.jabatan || '',
    unitKerja: request?.formulir1.identitas.unitKerja || (user.role === 'pemohon' ? user.bidang : ''),
    nomorWa: request?.formulir1.identitas.nomorWa || '',
    namaAtasanLangsung: request?.formulir1.identitas.namaAtasanLangsung || '',
  });

  const [eksternal, setEksternal] = useState({
    namaLembaga: request?.formulir1.eksternal?.namaLembaga || '',
    alamatLembaga: request?.formulir1.eksternal?.alamatLembaga || '',
    nomorSuratPermohonan: request?.formulir1.eksternal?.nomorSuratPermohonan || '',
    perihalSurat: request?.formulir1.eksternal?.perihalSurat || '',
    jumlahPeserta: request?.formulir1.eksternal?.jumlahPeserta || '',
    rundownRingkas: request?.formulir1.eksternal?.rundownRingkas || '',
    lampiranKeterangan: request?.formulir1.eksternal?.lampiranKeterangan || '',
  });

  const [barang, setBarang] = useState({
    assetId: request?.formulir1.barang.assetId || '',
    namaSpesifikasiBarang: request?.formulir1.barang.namaSpesifikasiBarang || '',
    nibarEbmd: request?.formulir1.barang.nibarEbmd || '',
    jumlahUnit: request?.formulir1.barang.jumlahUnit || 1,
    kondisi: request?.formulir1.barang.kondisi || 'Baik',
    keperluan: request?.formulir1.barang.keperluan || '',
    waktuMulai: request ? toDatetimeLocalValue(request.formulir1.barang.waktuMulai) : defaultStartLocal(),
    waktuSelesai: request ? toDatetimeLocalValue(request.formulir1.barang.waktuSelesai) : defaultEndLocal(),
    lokasiPenggunaan: request?.formulir1.barang.lokasiPenggunaan || '',
    keterangan: request?.formulir1.barang.keterangan || '',
  });

  const [signature, setSignature] = useState<string>(request?.formulir1.tandaTanganPemohon || '');

  const [conflictInfo, setConflictInfo] = useState<{ conflict: boolean; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [printVariant, setPrintVariant] = useState<'filled' | 'blank'>(isNew ? 'blank' : 'filled');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetCategoryFilter, setAssetCategoryFilter] = useState('ALL');

  const scopeFilteredAssets = useMemo(
    () => selectableAssets.filter((a) => isAssetAllowedForApplicant(a.aksesPeminjaman, isExternalMode)),
    [selectableAssets, isExternalMode]
  );

  const assetCategories = useMemo(
    () => Array.from(new Set(scopeFilteredAssets.map((a) => a.kategori).filter(Boolean))),
    [scopeFilteredAssets]
  );

  const filteredSelectableAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return scopeFilteredAssets.filter((a) => {
      if (assetCategoryFilter !== 'ALL' && a.kategori !== assetCategoryFilter) return false;
      if (!q) return true;
      const extraText = a.customFields ? Object.values(a.customFields).join(' ') : '';
      const hay = `${a.nama} ${a.spesifikasi} ${a.nibar} ${a.kategori} ${a.lokasiPenyimpanan} ${extraText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [scopeFilteredAssets, assetSearch, assetCategoryFilter]);

  const triggerPrint = (variant: 'filled' | 'blank') => {
    setPrintVariant(variant);
    setPreviewOpen(true);
  };

  useEffect(() => {
    if (!canEdit) return;
    if (!barang.namaSpesifikasiBarang || !barang.waktuMulai || !barang.waktuSelesai) {
      setConflictInfo(null);
      return;
    }
    const startDate = new Date(barang.waktuMulai);
    const endDate = new Date(barang.waktuSelesai);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setConflictInfo(null);
      return;
    }
    const timer = setTimeout(() => {
      const res = checkScheduleConflictFromLists(
        selectableAssets,
        requests,
        barang.assetId || undefined,
        barang.namaSpesifikasiBarang,
        startDate.toISOString(),
        endDate.toISOString(),
        barang.jumlahUnit,
        request?.id
      );
      setConflictInfo(res);
    }, 200);

    return () => clearTimeout(timer);
  }, [
    canEdit,
    selectableAssets,
    requests,
    barang.assetId,
    barang.namaSpesifikasiBarang,
    barang.waktuMulai,
    barang.waktuSelesai,
    barang.jumlahUnit,
    request?.id,
  ]);

  const handleSelectAssetPreset = (assetId: string) => {
    if (!assetId) {
      setBarang((prev) => ({ ...prev, assetId: '' }));
      return;
    }
    const asset = selectableAssets.find((a) => a.id === assetId);
    if (!asset) return;
    const displayNama = asset.spesifikasi ? `${asset.nama} (${asset.spesifikasi})` : asset.nama;
    setBarang((prev) => ({
      ...prev,
      assetId: asset.id,
      namaSpesifikasiBarang: displayNama,
      nibarEbmd: asset.nibar,
      kondisi: asset.kondisiDefault,
      lokasiPenggunaan: prev.lokasiPenggunaan || asset.lokasiPenyimpanan,
    }));
  };

  const handleSelectExternalFacilityPreset = (presetId: string) => {
    const preset = EXTERNAL_FACILITY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setBarang((prev) => ({
      ...prev,
      assetId: '',
      namaSpesifikasiBarang: preset.nama,
      nibarEbmd: preset.nibar,
      lokasiPenggunaan: preset.lokasi,
      keterangan: prev.keterangan || preset.keterangan,
    }));
  };

  const buildExternalPayload = (): ExternalApplicantInfo | undefined => {
    if (!isExternalMode) return undefined;
    return {
      isExternal: true,
      namaLembaga: eksternal.namaLembaga.trim(),
      alamatLembaga: eksternal.alamatLembaga.trim(),
      nomorSuratPermohonan: eksternal.nomorSuratPermohonan.trim() || '-',
      perihalSurat: eksternal.perihalSurat.trim(),
      jumlahPeserta: eksternal.jumlahPeserta.trim() || '-',
      rundownRingkas: eksternal.rundownRingkas.trim() || '-',
      lampiranKeterangan: eksternal.lampiranKeterangan.trim() || '-',
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const effectiveUnitKerja = isExternalMode
      ? identitas.unitKerja.trim() || eksternal.namaLembaga.trim()
      : identitas.unitKerja.trim();
    const effectiveNip = isExternalMode ? identitas.nip.trim() || '-' : identitas.nip.trim();
    const effectiveAtasan = isExternalMode
      ? identitas.namaAtasanLangsung.trim() || eksternal.namaLembaga.trim()
      : identitas.namaAtasanLangsung.trim();
    const effectiveNibar = isExternalMode ? barang.nibarEbmd.trim() || '-' : barang.nibarEbmd.trim();

    if (isExternalMode) {
      if (!eksternal.namaLembaga.trim() || !eksternal.alamatLembaga.trim() || !eksternal.perihalSurat.trim()) {
        setError('Nama lembaga/komunitas, alamat lembaga, dan perihal permohonan wajib diisi lengkap.');
        return;
      }
    }

    if (
      !identitas.nama.trim() ||
      !effectiveNip ||
      !identitas.jabatan.trim() ||
      !effectiveUnitKerja ||
      !identitas.nomorWa.trim() ||
      !effectiveAtasan
    ) {
      setError('Seluruh data identitas pemohon wajib diisi lengkap dan tidak boleh hanya spasi.');
      return;
    }
    if (!barang.namaSpesifikasiBarang.trim() || !effectiveNibar || !barang.keperluan.trim() || !barang.lokasiPenggunaan.trim()) {
      setError('Rincian barang/tempat, NIBAR (isi "-" jika ruangan umum), keperluan, dan lokasi wajib diisi.');
      return;
    }

    const startDate = new Date(barang.waktuMulai);
    const endDate = new Date(barang.waktuSelesai);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      setError('Waktu/tanggal selesai peminjaman harus valid dan lebih besar dari waktu mulai.');
      return;
    }

    if (!signature) {
      setError('Tanda tangan pemohon di layar wajib dibubuhkan terlebih dahulu.');
      return;
    }
    if (conflictInfo?.conflict) {
      setError(conflictInfo.message);
      return;
    }

    const extPayload = buildExternalPayload();
    const payload: Formulir1Data = {
      identitas: {
        nama: identitas.nama.trim(),
        nip: effectiveNip,
        jabatan: identitas.jabatan.trim(),
        unitKerja: effectiveUnitKerja,
        nomorWa: identitas.nomorWa.trim(),
        namaAtasanLangsung: effectiveAtasan,
      },
      barang: {
        ...barang,
        nibarEbmd: effectiveNibar,
        waktuMulai: startDate.toISOString(),
        waktuSelesai: endDate.toISOString(),
      },
      ...(extPayload ? { eksternal: extPayload } : {}),
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: signature,
      tanggalPengajuan: request?.formulir1.tanggalPengajuan || new Date().toISOString(),
    };

    setSubmitting(true);
    try {
      const savedRequest = isNew
        ? await createLoanRequest(user, payload, assets, requests)
        : await updateFormulir1(user, request, payload, assets, requests);
      setSuccessMsg(
        isNew
          ? `Permohonan ${savedRequest.nomorPermohonan} berhasil diajukan ke Pengurus Barang.`
          : 'Perubahan Formulir 1 berhasil disimpan dan diteruskan.'
      );
      onSaved(savedRequest);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gagal menyimpan Formulir 1.';
      if (raw.startsWith('{') && raw.includes('"operationType"')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
          setError(
            `Gagal menyimpan ke Firestore (${parsed.operationType || 'write'} pada ${parsed.path || 'requests'}): ${parsed.error || 'Periksa kelengkapan isian atau izin akun Anda.'}`
          );
        } catch {
          setError(raw);
        }
      } else {
        setError(raw);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const draftPreviewRequest: LoanRequest | null = isNew
    ? {
        id: 'draft',
        nomorPermohonan: '(Belum Diterbitkan)',
        ownerUserId: user.id,
        ownerBidang: (isExternalMode ? eksternal.namaLembaga : identitas.unitKerja) || user.bidang,
        status: 'Diajukan',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        formulir1: {
          identitas: {
            ...identitas,
            nip: identitas.nip || (isExternalMode ? '-' : ''),
            unitKerja: identitas.unitKerja || eksternal.namaLembaga,
            namaAtasanLangsung: identitas.namaAtasanLangsung || eksternal.namaLembaga,
          },
          barang: {
            ...barang,
            nibarEbmd: barang.nibarEbmd || (isExternalMode ? '-' : ''),
            waktuMulai: barang.waktuMulai ? new Date(barang.waktuMulai).toISOString() : '',
            waktuSelesai: barang.waktuSelesai ? new Date(barang.waktuSelesai).toISOString() : '',
          },
          ...(isExternalMode ? { eksternal: buildExternalPayload() } : {}),
          komitmenDicentang: [true, true, true, true, true, true],
          tandaTanganPemohon: signature,
          tanggalPengajuan: new Date().toISOString(),
        },
        activityLog: [],
      }
    : request;

  return (
    <>
      <FormPrintPreviewModal
        key={previewOpen ? `f1_${printVariant}_${request?.id || 'draft'}` : 'f1_closed'}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        formNumber={1}
        request={draftPreviewRequest}
        initialVariant={printVariant}
      />

      {/* Exact Printable A4 Sheet (Blank or Filled) */}
      <div className="print-sheet-only">
        <PrintableFormulir1 request={draftPreviewRequest} blank={printVariant === 'blank'} />
      </div>

      {/* Screen Interactive View */}
      <div className="screen-only bg-white border border-slate-200 rounded-lg p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#0F294A]">
              Formulir 1 — Formulir Peminjaman / Penggunaan Fasilitas Kantor
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {isNew
                ? 'Isi formulir secara digital atau cetak blangko kosong sebelum diisi.'
                : canEdit
                  ? 'Anda dapat menyunting data formulir ini secara manual selama status masih Diajukan atau Dikembalikan untuk Dilengkapi.'
                  : 'Berkas Formulir 1 terkunci karena sudah memasuki tahap verifikasi / pengesahan.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerPrint('blank')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Cetak Kosong</span>
            </button>
            {(!isNew || identitas.nama || barang.namaSpesifikasiBarang) && (
              <button
                type="button"
                onClick={() => triggerPrint('filled')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Terisi (PDF)</span>
              </button>
            )}
            {isNew && onCancelCreate && (
              <button
                type="button"
                onClick={onCancelCreate}
                className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
              >
                Batal
              </button>
            )}
          </div>
        </div>

        {/* Optional mode switch for Admin when testing external submission */}
        {user.role === 'admin' && isNew && (
          <div className="mb-5 p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F294A]">Jenis Pengajuan Formulir 1:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAdminExternalToggle(false)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  !adminExternalToggle ? 'bg-[#0F294A] text-white' : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                Internal Bidang DISPERSIP
              </button>
              <button
                type="button"
                onClick={() => setAdminExternalToggle(true)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  adminExternalToggle ? 'bg-[#0F294A] text-white' : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                Pemohon Luar Instansi (Umum)
              </button>
            </div>
          </div>
        )}

        {/* Official Letter Structure matching attachment 1 */}
        <div className="text-center font-serif text-slate-900 mb-5">
          <h4 className="text-sm sm:text-base font-bold uppercase">
            FORMULIR PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR
          </h4>
          <p className="text-xs sm:text-sm mt-0.5">
            Nomor :{' '}
            <span className="font-mono font-bold">
              {request?.nomorPermohonan || '(Diterbitkan Otomatis Saat Diajukan)'}
            </span>
          </p>
          {isExternalMode && (
            <p className="text-[11px] font-sans font-semibold text-blue-900 mt-1">
              Jalur Permohonan Masyarakat / Komunitas / Instansi Luar
            </p>
          )}
        </div>

        <div className="font-serif text-xs sm:text-sm text-slate-900 mb-6 space-y-0.5">
          <p>Kepada yth.</p>
          <p className="font-semibold">Kepala Dinas Perpustakaan dan Kearsipan</p>
          <p className="font-semibold">c.q. Kasubbag Umum Kepegawaian</p>
          <p>Dinas Perpustakaan dan Kearsipan</p>
          <p>di -</p>
          <p className="pl-6">tempat</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Section I: Identitas Pemohon */}
          <section className="space-y-3">
            <p className="text-xs sm:text-sm font-serif text-slate-900">
              Dengan hormat, saya yang bertanda tangan dibawah ini :
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">a. Nama</label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={identitas.nama}
                  onChange={(e) => setIdentitas({ ...identitas, nama: e.target.value })}
                  placeholder={isExternalMode ? 'Nama lengkap penanggung jawab / ketua' : 'Nama lengkap pegawai pemohon'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isExternalMode ? 'b. NIK / No. Identitas (isi "-" jika tidak ada)' : 'b. NIP'}
                </label>
                <input
                  type="text"
                  required={!isExternalMode}
                  disabled={!canEdit}
                  value={identitas.nip}
                  onChange={(e) => setIdentitas({ ...identitas, nip: e.target.value })}
                  placeholder={isExternalMode ? 'NIK KTP atau -' : '198XXXXXXXXXXXXXXX'}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">c. Jabatan</label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={identitas.jabatan}
                  onChange={(e) => setIdentitas({ ...identitas, jabatan: e.target.value })}
                  placeholder={
                    isExternalMode ? 'mis. Ketua / Sekretaris / Koordinator Acara' : 'Jabatan struktural / fungsional'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isExternalMode ? 'd. Lembaga / Komunitas / Instansi Asal' : 'd. Unit Kerja'}
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={identitas.unitKerja}
                  onChange={(e) => setIdentitas({ ...identitas, unitKerja: e.target.value })}
                  placeholder={isExternalMode ? 'mis. Mendongeng Banjarmasin / Sekolah' : 'Bidang / Sekretariat'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">e. Nomor WA</label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={identitas.nomorWa}
                  onChange={(e) => setIdentitas({ ...identitas, nomorWa: e.target.value })}
                  placeholder="08XXXXXXXXXX"
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isExternalMode ? 'f. Pimpinan / Penanggung Jawab Lembaga' : 'f. Nama Atasan Langsung'}
                </label>
                <input
                  type="text"
                  required={!isExternalMode}
                  disabled={!canEdit}
                  value={identitas.namaAtasanLangsung}
                  onChange={(e) => setIdentitas({ ...identitas, namaAtasanLangsung: e.target.value })}
                  placeholder={isExternalMode ? 'Nama Ketua / Pimpinan Lembaga' : 'Kepala Bidang / Kepala Subbagian'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
            </div>
          </section>

          {isExternalMode && (
            <section className="bg-slate-50 border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F294A] border-b border-slate-200 pb-2">
                <Building2 className="w-4 h-4 shrink-0" />
                <span>Identitas Lembaga / Komunitas &amp; Rincian Surat Permohonan Eksternal</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lembaga / Organisasi / Komunitas *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canEdit}
                    value={eksternal.namaLembaga}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEksternal((prev) => ({ ...prev, namaLembaga: val }));
                      if (!identitas.unitKerja || identitas.unitKerja === eksternal.namaLembaga) {
                        setIdentitas((prev) => ({ ...prev, unitKerja: val }));
                      }
                    }}
                    placeholder="mis. Mendongeng Banjarmasin / SDN ..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Surat Permohonan Resmi (jika ada)
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={eksternal.nomorSuratPermohonan}
                    onChange={(e) => setEksternal({ ...eksternal, nomorSuratPermohonan: e.target.value })}
                    placeholder="mis. 02/XII/DP-MB/2026 atau -"
                    className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alamat Lembaga &amp; Kontak / Media Sosial *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canEdit}
                    value={eksternal.alamatLembaga}
                    onChange={(e) => setEksternal({ ...eksternal, alamatLembaga: e.target.value })}
                    placeholder="mis. Jl. Gatot Subroto IX Komp. Pandan Wangi No. 37 Banjarmasin Timur (@mendongengbanjarmasin)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal Surat Permohonan *</label>
                  <input
                    type="text"
                    required
                    disabled={!canEdit}
                    value={eksternal.perihalSurat}
                    onChange={(e) => setEksternal({ ...eksternal, perihalSurat: e.target.value })}
                    placeholder="mis. Permohonan Kolaborasi dan Pemakaian Tempat Kegiatan"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perkiraan Jumlah &amp; Unsur Peserta
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={eksternal.jumlahPeserta}
                    onChange={(e) => setEksternal({ ...eksternal, jumlahPeserta: e.target.value })}
                    placeholder="mis. Total 40 orang (15 Anak TK/PAUD, 7 Pendamping, 10 Panitia)"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ringkasan Rundown / Susunan Kegiatan (opsional)
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={eksternal.rundownRingkas}
                    onChange={(e) => setEksternal({ ...eksternal, rundownRingkas: e.target.value })}
                    placeholder="mis. 09.30-09.45 Pembukaan; 09.45-10.15 Mendongeng; 10.25-10.55 Membaca Buku; 10.55-11.00 Penutup"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keterangan Lampiran / Dokumen Pendukung (opsional)
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={eksternal.lampiranKeterangan}
                    onChange={(e) => setEksternal({ ...eksternal, lampiranKeterangan: e.target.value })}
                    placeholder="mis. 1 berkas CV pemohon & rundown acara"
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                  />
                </div>
              </div>
            </section>
          )}

          {/* Section II: Rincian Barang */}
          <section className="space-y-3">
            <p className="text-xs sm:text-sm font-serif text-slate-900">
              Mengajukan permohonan penggunaan/ peminjaman fasilitas kantor dengan rincian sebagai berikut :
            </p>

            {canEdit && isExternalMode && (
              <div className="bg-blue-50/60 border border-blue-200 rounded-md p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#0F294A]">
                  Pilihan Cepat Tempat &amp; Fasilitas Publik Populer untuk Eksternal:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {EXTERNAL_FACILITY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectExternalFacilityPreset(preset.id)}
                      className="text-left p-2.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-[#0F294A] rounded-md transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-[#0F294A] leading-snug">{preset.nama}</p>
                      <p className="text-[11px] text-slate-500 mt-1">{preset.lokasi}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {canEdit && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F294A]">
                      Cari &amp; Pilih Fasilitas Aset BMD Resmi (atau isi manual pada kolom di bawah)
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Menampilkan {filteredSelectableAssets.length} dari {scopeFilteredAssets.length} aset untuk jalur{' '}
                      <strong>{isExternalMode ? 'Pemohon Luar Instansi' : 'Internal Instansi'}</strong>
                      {excelSchema?.fileName ? ` (Sumber Excel: ${excelSchema.fileName})` : ''}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {barang.assetId && (
                      <button
                        type="button"
                        onClick={() => handleSelectAssetPreset('')}
                        className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded cursor-pointer"
                      >
                        Beralih ke Input Manual
                      </button>
                    )}
                    {assets.length === 0 && onSeedSampleAssets && (
                      <button
                        type="button"
                        disabled={seedingAssets}
                        onClick={() => void onSeedSampleAssets()}
                        className="px-2.5 py-1 text-[11px] font-semibold text-[#0F294A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded cursor-pointer disabled:opacity-60"
                      >
                        {seedingAssets ? 'Menyimpan...' : 'Simpan 10 Contoh Aset ke Database'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Search & Category Filter Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="relative sm:col-span-8">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={assetSearch}
                      onChange={(e) => setAssetSearch(e.target.value)}
                      placeholder="Cari nama barang, NIBAR/kode, spesifikasi, atau kolom Excel lainnya..."
                      aria-label="Cari aset BMD"
                      className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
                    />
                    {assetSearch && (
                      <button
                        type="button"
                        onClick={() => setAssetSearch('')}
                        aria-label="Hapus kata kunci pencarian aset"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      value={assetCategoryFilter}
                      onChange={(e) => setAssetCategoryFilter(e.target.value)}
                      aria-label="Filter kategori aset"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md"
                    >
                      <option value="ALL">Semua Kategori ({scopeFilteredAssets.length})</option>
                      {assetCategories.map((kat) => (
                        <option key={kat} value={kat}>
                          {kat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Interactive Search Results List */}
                <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md bg-white divide-y divide-slate-100">
                  {filteredSelectableAssets.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Tidak ada aset yang cocok dengan pencarian &ldquo;{assetSearch}&rdquo;. Anda dapat mengubah kata
                      kunci atau langsung mengetik rincian barang secara manual di bawah.
                    </div>
                  ) : (
                    filteredSelectableAssets.map((a) => {
                      const isSelected = barang.assetId === a.id;
                      const scope = normalizeAssetBorrowScope(a.aksesPeminjaman);
                      const mappedVals = new Set(
                        [a.nama, a.spesifikasi, a.nibar, a.kategori, a.lokasiPenyimpanan].map((v) =>
                          String(v || '').trim().toLowerCase()
                        )
                      );
                      const extraEntries = a.customFields
                        ? Object.entries(a.customFields)
                            .filter(([, val]) => val && !mappedVals.has(val.trim().toLowerCase()))
                            .slice(0, 4)
                        : [];
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={!a.tersedia}
                          onClick={() => handleSelectAssetPreset(a.id)}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            !a.tersedia
                              ? 'bg-slate-50 text-slate-400 cursor-not-allowed'
                              : isSelected
                                ? 'bg-blue-50/90 border-l-4 border-l-[#0F294A] cursor-pointer'
                                : 'hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#0F294A]">{a.nama}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                {a.kategori}
                              </span>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                  scope === 'internal'
                                    ? 'bg-slate-100 text-slate-700'
                                    : scope === 'eksternal'
                                      ? 'bg-blue-50 text-blue-800'
                                      : 'bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                {ASSET_BORROW_SCOPE_LABELS[scope]}
                              </span>
                              {isSelected && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0F294A] text-white">
                                  Dipilih
                                </span>
                              )}
                            </div>
                            {a.spesifikasi && (
                              <p className="text-[11px] text-slate-600 mt-0.5 truncate">{a.spesifikasi}</p>
                            )}
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                              NIBAR {a.nibar} &middot; Lokasi: {a.lokasiPenyimpanan}
                            </p>
                            {extraEntries.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {extraEntries.map(([k, v]) => (
                                  <span
                                    key={k}
                                    className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"
                                  >
                                    {k}: <strong className="font-medium text-slate-800">{v}</strong>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1 text-[11px]">
                            <span className="font-semibold text-slate-800 tabular-nums">
                              Stok: {a.jumlahTotal} unit
                            </span>
                            <span
                              className={`font-semibold ${
                                a.tersedia ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {a.tersedia ? 'Tersedia' : 'Nonaktif'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {assets.length === 0 && (
                  <p className="text-[11px] text-slate-500">
                    10 contoh aset percobaan sudah siap dipilih; saat permohonan diajukan, daftar contoh aset otomatis
                    tersimpan ke Firestore.
                  </p>
                )}
              </div>
            )}

            {conflictInfo && canEdit && (
              <div
                className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
                  conflictInfo.conflict
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {conflictInfo.conflict ? (
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                )}
                <span>{conflictInfo.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  a. Nama dan Spesifikasi Barang
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={barang.namaSpesifikasiBarang}
                  onChange={(e) => setBarang({ ...barang, namaSpesifikasiBarang: e.target.value })}
                  placeholder="Contoh: Proyektor LCD Epson EB-X500 & Layar Tripod"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isExternalMode ? 'b. NIBAR Ebmd (isi "-" jika ruangan umum)' : 'b. NIBAR Ebmd'}
                </label>
                <input
                  type="text"
                  required={!isExternalMode}
                  disabled={!canEdit}
                  value={barang.nibarEbmd}
                  onChange={(e) => setBarang({ ...barang, nibarEbmd: e.target.value })}
                  placeholder={isExternalMode ? 'Kode NIBAR atau -' : '1.3.2.XX.XX.XX.XXX.XXX'}
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">c. Jumlah unit</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    disabled={!canEdit}
                    value={barang.jumlahUnit}
                    onChange={(e) => setBarang({ ...barang, jumlahUnit: Math.max(1, Number(e.target.value || 1)) })}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-md disabled:bg-slate-50 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">d. Kondisi</label>
                  <select
                    disabled={!canEdit}
                    value={barang.kondisi}
                    onChange={(e) => setBarang({ ...barang, kondisi: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50 bg-white"
                  >
                    <option value="Baik">Baik</option>
                    <option value="Kurang Baik">Kurang Baik</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">e. Keperluan</label>
                <textarea
                  rows={2}
                  required
                  disabled={!canEdit}
                  value={barang.keperluan}
                  onChange={(e) => setBarang({ ...barang, keperluan: e.target.value })}
                  placeholder="Uraikan keperluan kedinasan"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  f. Waktu/tanggal Mulai
                </label>
                <input
                  type="datetime-local"
                  required
                  disabled={!canEdit}
                  value={barang.waktuMulai}
                  onChange={(e) => setBarang({ ...barang, waktuMulai: e.target.value })}
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  f. Waktu/tanggal Selesai
                </label>
                <input
                  type="datetime-local"
                  required
                  disabled={!canEdit}
                  value={barang.waktuSelesai}
                  onChange={(e) => setBarang({ ...barang, waktuSelesai: e.target.value })}
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">g. Lokasi</label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={barang.lokasiPenggunaan}
                  onChange={(e) => setBarang({ ...barang, lokasiPenggunaan: e.target.value })}
                  placeholder="Lokasi penggunaan fasilitas"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">h. Keterangan</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={barang.keterangan}
                  onChange={(e) => setBarang({ ...barang, keterangan: e.target.value })}
                  placeholder="Opsional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
            </div>
          </section>

          {/* Section III: 6 Butir Pernyataan Komitmen */}
          <section className="space-y-3">
            <div className="border-b border-slate-200 pb-1.5">
              <p className="text-xs sm:text-sm font-serif font-semibold text-slate-900">
                Dengan menandatangani formulir ini, saya menyatakan berkomitmen penuh untuk :
              </p>
            </div>

            <ol className="space-y-2 bg-slate-50 border border-slate-200 rounded-md p-4">
              {PERNYATAAN_KOMITMEN_F1.map((teks, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800 leading-relaxed">
                  <span className="font-mono font-semibold text-slate-900 shrink-0">{idx + 1}.</span>
                  <span>{teks}</span>
                </li>
              ))}
            </ol>
          </section>

          <p className="text-xs sm:text-sm font-serif text-slate-900">
            Demikian surat permohonan peminjaman ini disampaikan, atas pertimbangannya diucapkan terima kasih.
          </p>

          {/* Section IV: Tanda Tangan Pemohon */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div className="text-xs text-slate-600 space-y-1">
              <p>Tanggal Pengajuan:</p>
              <p className="font-semibold text-slate-900 tabular-nums">
                {formatTanggalIndonesia(request?.formulir1.tanggalPengajuan || new Date().toISOString(), false)}
              </p>
              <p className="pt-2">Atasan Langsung: {identitas.namaAtasanLangsung || '—'}</p>
            </div>
            <div>
              <SignaturePad
                label={`Pemohon (${identitas.nama || 'nama lengkap'})`}
                value={signature}
                onChange={setSignature}
                readOnly={!canEdit}
                helperText={canEdit ? 'Gunakan kursor atau sentuhan layar untuk membubuhkan tanda tangan.' : undefined}
              />
            </div>
          </section>

          {error && <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>}
          {successMsg && (
            <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              {successMsg}
            </div>
          )}

          {canEdit && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="submit"
                disabled={submitting || Boolean(conflictInfo?.conflict)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {isNew ? <Send className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                <span>
                  {submitting
                    ? 'Menyimpan...'
                    : isNew
                      ? 'Ajukan Permohonan Resmi'
                      : 'Simpan Perubahan & Ajukan Ulang'}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    </>
  );
};
