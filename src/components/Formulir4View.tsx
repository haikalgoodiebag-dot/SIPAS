import React, { useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, FileText, Lock, Printer } from 'lucide-react';
import { formatTanggalIndonesia } from '../constants/officialData';
import type { AuthUser, LoanRequest } from '../types';
import { apiFetch, compressImageFileToDataUrl } from '../utils/api';
import { FormPrintPreviewModal, PrintableFormulir4 } from './PrintableForms';
import { SignaturePad } from './SignaturePad';

interface Formulir4ViewProps {
  user: AuthUser;
  request: LoanRequest;
  onUpdated: (updated: LoanRequest) => void;
}

export const Formulir4View: React.FC<Formulir4ViewProps> = ({ user, request, onUpdated }) => {
  const suratIzinTerbit = Boolean(request.formulir3?.pengesahanKepalaDinas);

  // Bagian A state
  const canFill4A = user.role === 'pengurus_barang' && request.status === 'Surat Izin Terbit (Siap Serah Terima)';
  const [fotoAwal, setFotoAwal] = useState(request.formulir4A?.fotoKondisiAwal || '');
  const [kondisiFasilitas, setKondisiFasilitas] = useState(
    request.formulir4A?.kondisiFasilitas || request.formulir1.barang.kondisi || 'Baik'
  );
  const [kelengkapanAwal, setKelengkapanAwal] = useState(
    request.formulir4A?.kelengkapan || 'Lengkap sesuai spesifikasi'
  );
  const [catatanAwal, setCatatanAwal] = useState(
    request.formulir4A?.catatanKondisiAwal || 'Aset diserahkan dalam kondisi baik, bersih, dan lengkap.'
  );
  const [namaPenerima, setNamaPenerima] = useState(
    request.formulir4A?.namaPenerima || request.formulir1.identitas.nama
  );
  const [sig4APB, setSig4APB] = useState(request.formulir4A?.tandaTanganPengurusBarang || '');
  const [sig4APemohon, setSig4APemohon] = useState(request.formulir4A?.tandaTanganPemohon || '');
  const [loading4A, setLoading4A] = useState(false);
  const [err4A, setErr4A] = useState('');

  // Bagian B state
  const canPemohonMarkReturn = user.role === 'pemohon' && request.status === 'Sedang Dipinjam';
  const canFill4B =
    user.role === 'pengurus_barang' &&
    (request.status === 'Sedang Dipinjam' || request.status === 'Menunggu Konfirmasi Pengembalian');
  const [fotoAkhir, setFotoAkhir] = useState(request.formulir4B?.fotoKondisiAkhir || '');
  const [kondisiAkhir, setKondisiAkhir] = useState(request.formulir4B?.kondisiAkhir || 'Baik');
  const [kelengkapanAkhir, setKelengkapanAkhir] = useState(
    request.formulir4B?.kelengkapan || 'Lengkap sesuai serah terima awal'
  );
  const [catatanAkhir, setCatatanAkhir] = useState(
    request.formulir4B?.catatanKondisiAkhir || 'Aset diterima kembali dan diperiksa kondisinya.'
  );
  const [namaPengembali, setNamaPengembali] = useState(
    request.formulir4B?.namaPengembali || request.formulir1.identitas.nama
  );
  const [adaInsiden, setAdaInsiden] = useState<'Ya' | 'Tidak' | ''>(request.formulir4B?.adaInsiden || 'Tidak');
  const [uraianKejadian, setUraianKejadian] = useState(request.formulir4B?.uraianKejadian || '');
  const [tindakanAwal, setTindakanAwal] = useState(request.formulir4B?.tindakanAwal || '');
  const [sig4BPB, setSig4BPB] = useState(request.formulir4B?.tandaTanganPengurusBarang || '');
  const [sig4BPemohon, setSig4BPemohon] = useState(request.formulir4B?.tandaTanganPemohon || '');
  const [loading4B, setLoading4B] = useState(false);
  const [err4B, setErr4B] = useState('');

  const [printVariant, setPrintVariant] = useState<'filled' | 'blank'>('filled');
  const [previewOpen, setPreviewOpen] = useState(false);

  const triggerPrint = (variant: 'filled' | 'blank') => {
    setPrintVariant(variant);
    setPreviewOpen(true);
  };

  const previewRequest: LoanRequest = {
    ...request,
    formulir4A:
      request.formulir4A ||
      (canFill4A
        ? {
            fotoKondisiAwal: fotoAwal,
            kondisiFasilitas,
            kelengkapan: kelengkapanAwal,
            catatanKondisiAwal: catatanAwal,
            tandaTanganPengurusBarang: sig4APB,
            tandaTanganPemohon: sig4APemohon,
            namaPengurusBarang: 'Hj. AMINAH, SE',
            nipPengurusBarang: '197712102007012018',
            namaPenerima,
            waktuSerahTerima: '',
          }
        : undefined),
    formulir4B:
      request.formulir4B ||
      (canFill4B
        ? {
            fotoKondisiAkhir: fotoAkhir,
            kondisiAkhir,
            kelengkapan: kelengkapanAkhir,
            catatanKondisiAkhir: catatanAkhir,
            tandaTanganPengurusBarang: sig4BPB,
            tandaTanganPemohon: sig4BPemohon,
            adaInsiden: adaInsiden || 'Tidak',
            uraianKejadian,
            tindakanAwal,
            namaPengurusBarang: 'Hj. AMINAH, SE',
            nipPengurusBarang: '197712102007012018',
            namaPengembali,
            waktuPengembalian: '',
          }
        : undefined),
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (dataUrl: string) => void,
    errSetter: (msg: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    errSetter('');
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setter(compressed);
    } catch (err) {
      errSetter(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleSubmit4A = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr4A('');
    if (!fotoAwal) {
      setErr4A('Foto kondisi awal aset wajib dilampirkan.');
      return;
    }
    if (!sig4APB || !sig4APemohon) {
      setErr4A('Tanda tangan Pengurus Barang dan Pemohon wajib dibubuhkan di layar.');
      return;
    }
    setLoading4A(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir4a`, {
        method: 'POST',
        body: JSON.stringify({
          fotoKondisiAwal: fotoAwal,
          kondisiFasilitas,
          kelengkapan: kelengkapanAwal,
          catatanKondisiAwal: catatanAwal,
          namaPenerima,
          tandaTanganPengurusBarang: sig4APB,
          tandaTanganPemohon: sig4APemohon,
        }),
      });
      onUpdated(data.request);
    } catch (err) {
      setErr4A(err instanceof Error ? err.message : 'Gagal menyimpan serah terima Formulir 4A.');
    } finally {
      setLoading4A(false);
    }
  };

  const handleMarkReturn = async () => {
    setErr4B('');
    setLoading4B(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/mark-return`, {
        method: 'POST',
      });
      onUpdated(data.request);
    } catch (err) {
      setErr4B(err instanceof Error ? err.message : 'Gagal menandai pengembalian.');
    } finally {
      setLoading4B(false);
    }
  };

  const handleSubmit4B = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr4B('');
    if (!fotoAkhir) {
      setErr4B('Foto kondisi akhir aset wajib dilampirkan.');
      return;
    }
    if (!sig4BPB || !sig4BPemohon) {
      setErr4B('Tanda tangan kedua pihak (Pengurus Barang & Pemohon) wajib dibubuhkan.');
      return;
    }
    if (adaInsiden === 'Ya' && (!uraianKejadian.trim() || !tindakanAwal.trim())) {
      setErr4B('Jika terdapat insiden (Ya), uraian kejadian dan tindakan awal wajib diisi.');
      return;
    }
    setLoading4B(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir4b`, {
        method: 'POST',
        body: JSON.stringify({
          fotoKondisiAkhir: fotoAkhir,
          kondisiAkhir,
          kelengkapan: kelengkapanAkhir,
          catatanKondisiAkhir: catatanAkhir,
          namaPengembali,
          adaInsiden,
          uraianKejadian,
          tindakanAwal,
          tandaTanganPengurusBarang: sig4BPB,
          tandaTanganPemohon: sig4BPemohon,
        }),
      });
      onUpdated(data.request);
    } catch (err) {
      setErr4B(err instanceof Error ? err.message : 'Gagal menyimpan pengembalian Formulir 4B.');
    } finally {
      setLoading4B(false);
    }
  };

  if (!suratIzinTerbit) {
    return (
      <>
        <FormPrintPreviewModal
          key={previewOpen ? `f4_locked_${request.id}` : 'f4_locked_closed'}
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          formNumber={4}
          request={previewRequest}
          initialVariant="blank"
        />
        <div className="print-sheet-only">
          <PrintableFormulir4 blank />
        </div>
        <div className="screen-only bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">
            Formulir 4 (Serah Terima &amp; Pengembalian) Terkunci
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Serah terima fasilitas (Bagian A) hanya dapat dilakukan setelah Surat Ijin (Formulir 3) resmi disahkan dan
            diterbitkan oleh Kepala Dinas.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => triggerPrint('blank')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Cetak Blangko Formulir 4 Kosong</span>
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <FormPrintPreviewModal
        key={previewOpen ? `f4_${printVariant}_${request.id}` : 'f4_closed'}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        formNumber={4}
        request={previewRequest}
        initialVariant={printVariant}
      />

      <div className="print-sheet-only">
        <PrintableFormulir4 request={previewRequest} blank={printVariant === 'blank'} />
      </div>

      <div className="screen-only bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#0F294A]">
              Formulir 4 — Formulir Serah Terima dan Pengembalian Peminjaman / Penggunaan Fasilitas Kantor
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Dokumentasi foto kondisi awal &amp; akhir, kelengkapan, tanda tangan kedua pihak, serta pencatatan insiden.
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
            <button
              type="button"
              onClick={() => triggerPrint('filled')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Terisi (PDF)</span>
            </button>
          </div>
        </div>

        <div className="text-xs sm:text-sm font-serif grid grid-cols-1 sm:grid-cols-2 gap-2 border border-slate-200 rounded-md p-3.5 bg-slate-50">
          <div>
            <span className="text-slate-500">Nomor Permohonan:</span>{' '}
            <strong className="font-mono">{request.nomorPermohonan}</strong>
          </div>
          <div>
            <span className="text-slate-500">Unit Pemohon:</span> <strong>{request.ownerBidang}</strong>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500">Aset BMD:</span>{' '}
            <strong>
              {request.formulir1.barang.namaSpesifikasiBarang} ({request.formulir1.barang.jumlahUnit} unit &middot;
              NIBAR {request.formulir1.barang.nibarEbmd})
            </strong>
          </div>
        </div>

        {/* A. SERAH TERIMA FASILITAS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F294A]">A. SERAH TERIMA FASILITAS</h4>
              <p className="text-xs text-slate-600">Diisi pada saat fasilitas diserahkan &middot; Pengurus Barang: Hj. AMINAH, SE</p>
            </div>
            {request.formulir4A && (
              <span className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Diserahterimakan</span>
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit4A} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Foto Kondisi Awal (Terlampir)</label>
                {canFill4A && (
                  <label className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F294A] bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-md cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span>{fotoAwal ? 'Ganti Foto Kondisi Awal' : 'Unggah / Ambil Foto Kondisi Awal'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handlePhotoUpload(e, setFotoAwal, setErr4A)}
                      className="hidden"
                    />
                  </label>
                )}
                {(canFill4A ? fotoAwal : request.formulir4A?.fotoKondisiAwal) ? (
                  <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50">
                    <img
                      src={canFill4A ? fotoAwal : request.formulir4A?.fotoKondisiAwal}
                      alt="Foto kondisi awal aset"
                      referrerPolicy="no-referrer"
                      className="w-full h-48 object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-32 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                    Belum ada foto kondisi awal
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pengguna / Peminjam</label>
                  <input
                    type="text"
                    disabled={!canFill4A}
                    value={canFill4A ? namaPenerima : request.formulir4A?.namaPenerima || request.formulir1.identitas.nama}
                    onChange={(e) => setNamaPenerima(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi Fasilitas</label>
                    <input
                      type="text"
                      disabled={!canFill4A}
                      value={
                        canFill4A
                          ? kondisiFasilitas
                          : request.formulir4A?.kondisiFasilitas || request.formulir1.barang.kondisi
                      }
                      onChange={(e) => setKondisiFasilitas(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kelengkapan</label>
                    <input
                      type="text"
                      disabled={!canFill4A}
                      value={canFill4A ? kelengkapanAwal : request.formulir4A?.kelengkapan || 'Lengkap'}
                      onChange={(e) => setKelengkapanAwal(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                  <textarea
                    rows={2}
                    disabled={!canFill4A}
                    value={canFill4A ? catatanAwal : request.formulir4A?.catatanKondisiAwal || ''}
                    onChange={(e) => setCatatanAwal(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                  />
                </div>
                {request.formulir4A?.waktuSerahTerima && (
                  <p className="text-xs text-slate-600 tabular-nums">
                    Tanggal/Jam Serah Terima: {formatTanggalIndonesia(request.formulir4A.waktuSerahTerima)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              <SignaturePad
                label="Yang menyerahkan, Pengurus Barang (Hj. AMINAH, SE)"
                value={canFill4A ? sig4APB : request.formulir4A?.tandaTanganPengurusBarang}
                onChange={setSig4APB}
                readOnly={!canFill4A}
                compact
              />
              <SignaturePad
                label="Yang menerima, Pengguna / Peminjam"
                value={canFill4A ? sig4APemohon : request.formulir4A?.tandaTanganPemohon}
                onChange={setSig4APemohon}
                readOnly={!canFill4A}
                compact
              />
            </div>

            {err4A && <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">{err4A}</div>}

            {canFill4A && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading4A}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {loading4A ? 'Menyimpan Serah Terima...' : 'Sahkan Serah Terima Fasilitas (Bagian A)'}
                </button>
              </div>
            )}
          </form>
        </section>

        {/* B. PENGEMBALIAN FASILITAS */}
        <section className="space-y-4 pt-6 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F294A]">B. PENGEMBALIAN FASILITAS</h4>
              <p className="text-xs text-slate-600">Diisi setelah selesai penggunaan</p>
            </div>
            {request.formulir4B && (
              <span className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pengembalian Selesai</span>
              </span>
            )}
          </div>

          {canPemohonMarkReturn && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-blue-950">
                <p className="font-bold">Konfirmasi Pengembalian dari Bidang Pemohon</p>
                <p className="mt-0.5">
                  Jika fasilitas telah selesai digunakan dan siap diserahkan kembali ke Pengurus Barang, tandai
                  pengembalian agar Pengurus Barang memproses Bagian B.
                </p>
              </div>
              <button
                type="button"
                onClick={handleMarkReturn}
                disabled={loading4B}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tandai Pengembalian Aset
              </button>
            </div>
          )}

          {request.pemohonMarkedReturn && !request.formulir4B && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
              Pemohon telah menandai pengembalian pada {formatTanggalIndonesia(request.pemohonMarkedReturnAt)}. Menunggu
              pemeriksaan akhir dan penandatanganan Bagian B oleh Pengurus Barang.
            </div>
          )}

          {!request.formulir4A ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
              Bagian B terbuka setelah Serah Terima Fasilitas (Bagian A) disahkan.
            </div>
          ) : (
            <form onSubmit={handleSubmit4B} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">Foto Kondisi Akhir (Terlampir)</label>
                  {canFill4B && (
                    <label className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0F294A] bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 rounded-md cursor-pointer">
                      <Camera className="w-4 h-4" />
                      <span>{fotoAkhir ? 'Ganti Foto Kondisi Akhir' : 'Unggah / Ambil Foto Kondisi Akhir'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handlePhotoUpload(e, setFotoAkhir, setErr4B)}
                        className="hidden"
                      />
                    </label>
                  )}
                  {(canFill4B ? fotoAkhir : request.formulir4B?.fotoKondisiAkhir) ? (
                    <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50">
                      <img
                        src={canFill4B ? fotoAkhir : request.formulir4B?.fotoKondisiAkhir}
                        alt="Foto kondisi akhir aset"
                        referrerPolicy="no-referrer"
                        className="w-full h-48 object-cover"
                      />
                    </div>
                  ) : (
                    <div className="h-32 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                      Belum ada foto kondisi akhir
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Pengguna / Peminjam
                    </label>
                    <input
                      type="text"
                      disabled={!canFill4B}
                      value={
                        canFill4B ? namaPengembali : request.formulir4B?.namaPengembali || request.formulir1.identitas.nama
                      }
                      onChange={(e) => setNamaPengembali(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Kondisi Akhir</label>
                      <input
                        type="text"
                        disabled={!canFill4B}
                        value={canFill4B ? kondisiAkhir : request.formulir4B?.kondisiAkhir || 'Baik'}
                        onChange={(e) => setKondisiAkhir(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Kelengkapan</label>
                      <input
                        type="text"
                        disabled={!canFill4B}
                        value={canFill4B ? kelengkapanAkhir : request.formulir4B?.kelengkapan || 'Lengkap'}
                        onChange={(e) => setKelengkapanAkhir(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Kondisi Akhir</label>
                    <textarea
                      rows={2}
                      disabled={!canFill4B}
                      value={canFill4B ? catatanAkhir : request.formulir4B?.catatanKondisiAkhir || ''}
                      onChange={(e) => setCatatanAkhir(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                    />
                  </div>
                  {request.formulir4B?.waktuPengembalian && (
                    <p className="text-xs text-slate-600 tabular-nums">
                      Tanggal/Jam Pengembalian: {formatTanggalIndonesia(request.formulir4B.waktuPengembalian)}
                    </p>
                  )}
                </div>
              </div>

              {/* Pencatatan Insiden */}
              <div className="border border-slate-200 rounded-md p-4 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F294A] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Terdapat kerusakan / kehilangan / penyalahgunaan</span>
                  </span>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="ada_insiden"
                        disabled={!canFill4B}
                        checked={(canFill4B ? adaInsiden : request.formulir4B?.adaInsiden) === 'Tidak'}
                        onChange={() => setAdaInsiden('Tidak')}
                      />
                      <span>Tidak</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="ada_insiden"
                        disabled={!canFill4B}
                        checked={(canFill4B ? adaInsiden : request.formulir4B?.adaInsiden) === 'Ya'}
                        onChange={() => setAdaInsiden('Ya')}
                      />
                      <span className="text-red-700">Ya</span>
                    </label>
                  </div>
                </div>

                {(canFill4B ? adaInsiden : request.formulir4B?.adaInsiden) === 'Ya' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Uraian Kejadian</label>
                      <textarea
                        rows={2}
                        disabled={!canFill4B}
                        value={canFill4B ? uraianKejadian : request.formulir4B?.uraianKejadian || ''}
                        onChange={(e) => setUraianKejadian(e.target.value)}
                        placeholder="Jelaskan kerusakan, kehilangan komponen, atau penyalahgunaan"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tindakan Awal</label>
                      <textarea
                        rows={2}
                        disabled={!canFill4B}
                        value={canFill4B ? tindakanAwal : request.formulir4B?.tindakanAwal || ''}
                        onChange={(e) => setTindakanAwal(e.target.value)}
                        placeholder="Langkah tindak lanjut / penggantian / berita acara insiden"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                <SignaturePad
                  label="Yang menyerahkan, Pengguna / Peminjam"
                  value={canFill4B ? sig4BPemohon : request.formulir4B?.tandaTanganPemohon}
                  onChange={setSig4BPemohon}
                  readOnly={!canFill4B}
                  compact
                />
                <SignaturePad
                  label="Yang menerima, Pengurus Barang (Hj. AMINAH, SE)"
                  value={canFill4B ? sig4BPB : request.formulir4B?.tandaTanganPengurusBarang}
                  onChange={setSig4BPB}
                  readOnly={!canFill4B}
                  compact
                />
              </div>

              {err4B && <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">{err4B}</div>}

              {canFill4B && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loading4B}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                  >
                    {loading4B ? 'Menyimpan Pengembalian...' : 'Sahkan Pengembalian Fasilitas (Bagian B)'}
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </>
  );
};
