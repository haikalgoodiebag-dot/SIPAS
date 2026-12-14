import React, { useState } from 'react';
import { CheckCircle2, FileText, Printer } from 'lucide-react';
import { formatTanggalIndonesia, UNSUR_PEMERIKSAAN_F2A } from '../constants/officialData';
import type { AuthUser, LoanRequest, PemeriksaanUnsurItem } from '../types';
import { apiFetch } from '../utils/api';
import { FormPrintPreviewModal, PrintableFormulir2 } from './PrintableForms';
import { SignaturePad } from './SignaturePad';

interface Formulir2ViewProps {
  user: AuthUser;
  request: LoanRequest;
  onUpdated: (updated: LoanRequest) => void;
}

export const Formulir2View: React.FC<Formulir2ViewProps> = ({ user, request, onUpdated }) => {
  const canEdit2A =
    user.role === 'pengurus_barang' &&
    (request.status === 'Diajukan' || request.status === 'Dikembalikan untuk Dilengkapi');

  const canEdit2B =
    user.role === 'kasubbag_umpeg' && request.status === 'Terverifikasi (Menunggu Persetujuan Kasubbag)';

  // State 2A
  const [pemeriksaan, setPemeriksaan] = useState<PemeriksaanUnsurItem[]>(
    request.formulir2A?.pemeriksaan ||
      UNSUR_PEMERIKSAAN_F2A.map((uraian, idx) => ({
        nomor: idx + 1,
        uraian,
        hasil: idx === 4 || idx === 5 ? 'Tidak' : 'Ya',
      }))
  );
  const [catatan2A, setCatatan2A] = useState(request.formulir2A?.catatan || '');
  const [status2A, setStatus2A] = useState<
    'Dapat diproses' | 'Dikembalikan untuk dilengkapi' | 'Tidak dapat diproses' | ''
  >(request.formulir2A?.statusVerifikasi || 'Dapat diproses');
  const [sig2A, setSig2A] = useState(request.formulir2A?.tandaTanganPengurusBarang || '');
  const [loading2A, setLoading2A] = useState(false);
  const [err2A, setErr2A] = useState('');

  // State 2B
  const [keputusan2B, setKeputusan2B] = useState<'Disetujui' | 'Disetujui dengan Syarat' | 'Ditolak' | ''>(
    request.formulir2B?.keputusan || 'Disetujui'
  );
  const [alasan2B, setAlasan2B] = useState(request.formulir2B?.alasanAtauSyarat || '');
  const [sig2B, setSig2B] = useState(request.formulir2B?.tandaTanganKasubbag || '');
  const [loading2B, setLoading2B] = useState(false);
  const [err2B, setErr2B] = useState('');

  const [printVariant, setPrintVariant] = useState<'filled' | 'blank'>('filled');
  const [previewOpen, setPreviewOpen] = useState(false);

  const triggerPrint = (variant: 'filled' | 'blank') => {
    setPrintVariant(variant);
    setPreviewOpen(true);
  };

  const previewRequest: LoanRequest = {
    ...request,
    formulir2A:
      request.formulir2A ||
      (canEdit2A
        ? {
            pemeriksaan,
            catatan: catatan2A,
            statusVerifikasi: status2A || 'Dapat diproses',
            tandaTanganPengurusBarang: sig2A,
            namaPemeriksa: 'Hj. AMINAH, SE',
            nipPemeriksa: '197712102007012018',
            waktuVerifikasi: '',
          }
        : undefined),
    formulir2B:
      request.formulir2B ||
      (canEdit2B
        ? {
            keputusan: keputusan2B || 'Disetujui',
            alasanAtauSyarat: alasan2B,
            tandaTanganKasubbag: sig2B,
            namaPejabat: 'HJ. NINA DELWINA, S.I.KOM',
            nipPejabat: '198212042009032008',
            waktuPersetujuan: '',
          }
        : undefined),
  };

  const handleSubmit2A = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr2A('');
    if (!status2A) {
      setErr2A('Pilih status verifikasi.');
      return;
    }
    if (!sig2A) {
      setErr2A('Tanda tangan Pengurus Barang di layar wajib dibubuhkan.');
      return;
    }
    setLoading2A(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir2a`, {
        method: 'POST',
        body: JSON.stringify({
          pemeriksaan,
          catatan: catatan2A,
          statusVerifikasi: status2A,
          tandaTanganPengurusBarang: sig2A,
        }),
      });
      onUpdated(data.request);
    } catch (err) {
      setErr2A(err instanceof Error ? err.message : 'Gagal menyimpan verifikasi Formulir 2A.');
    } finally {
      setLoading2A(false);
    }
  };

  const handleSubmit2B = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr2B('');
    if (!keputusan2B) {
      setErr2B('Pilih keputusan persetujuan.');
      return;
    }
    if (!sig2B) {
      setErr2B('Tanda tangan Kasubbag Umum dan Kepegawaian di layar wajib dibubuhkan.');
      return;
    }
    setLoading2B(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir2b`, {
        method: 'POST',
        body: JSON.stringify({
          keputusan: keputusan2B,
          alasanAtauSyarat: alasan2B,
          tandaTanganKasubbag: sig2B,
        }),
      });
      onUpdated(data.request);
    } catch (err) {
      setErr2B(err instanceof Error ? err.message : 'Gagal menyimpan persetujuan Formulir 2B.');
    } finally {
      setLoading2B(false);
    }
  };

  return (
    <>
      <FormPrintPreviewModal
        key={previewOpen ? `f2_${printVariant}_${request.id}` : 'f2_closed'}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        formNumber={2}
        request={previewRequest}
        initialVariant={printVariant}
      />

      <div className="print-sheet-only">
        <PrintableFormulir2 request={previewRequest} blank={printVariant === 'blank'} />
      </div>

      <div className="screen-only bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#0F294A]">
              Formulir 2 — Formulir Verifikasi dan Persetujuan Peminjaman / Penggunaan Fasilitas Kantor
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Bagian A diisi oleh Pengurus Barang dan Bagian B diisi oleh Pejabat yang Berwenang (Kasubbag Umum dan
              Kepegawaian).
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
            <span className="text-slate-500">Barang / Fasilitas:</span>{' '}
            <strong>
              {request.formulir1.barang.namaSpesifikasiBarang} ({request.formulir1.barang.jumlahUnit} unit &middot;
              NIBAR {request.formulir1.barang.nibarEbmd})
            </strong>
          </div>
        </div>

        {/* A. Verifikasi */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F294A]">A. Verifikasi — Diisi oleh Pengurus Barang</h4>
              <p className="text-xs text-slate-600">Hj. AMINAH, SE &middot; NIP 197712102007012018</p>
            </div>
            {request.formulir2A && (
              <span className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{request.formulir2A.statusVerifikasi}</span>
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit2A} className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <th className="py-2.5 px-3 font-semibold">Unsur Verifikasi</th>
                    <th className="py-2.5 px-3 w-40 text-center font-semibold">Hasil (Ya / Tidak)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pemeriksaan.map((item, idx) => (
                    <tr key={item.nomor}>
                      <td className="py-2.5 px-3 text-slate-800">{UNSUR_PEMERIKSAAN_F2A[idx] || item.uraian}</td>
                      <td className="py-2.5 px-3 text-center">
                        {canEdit2A ? (
                          <div className="inline-flex items-center gap-4">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="radio"
                                name={`unsur_${item.nomor}`}
                                checked={item.hasil === 'Ya'}
                                onChange={() => {
                                  const next = [...pemeriksaan];
                                  next[idx] = {
                                    ...item,
                                    uraian: UNSUR_PEMERIKSAAN_F2A[idx] || item.uraian,
                                    hasil: 'Ya',
                                  };
                                  setPemeriksaan(next);
                                }}
                              />
                              <span>Ya</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="radio"
                                name={`unsur_${item.nomor}`}
                                checked={item.hasil === 'Tidak'}
                                onChange={() => {
                                  const next = [...pemeriksaan];
                                  next[idx] = {
                                    ...item,
                                    uraian: UNSUR_PEMERIKSAAN_F2A[idx] || item.uraian,
                                    hasil: 'Tidak',
                                  };
                                  setPemeriksaan(next);
                                }}
                              />
                              <span>Tidak</span>
                            </label>
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {request.formulir2A?.pemeriksaan[idx]?.hasil || '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Verifikasi</label>
                <select
                  disabled={!canEdit2A}
                  value={canEdit2A ? status2A : request.formulir2A?.statusVerifikasi || ''}
                  onChange={(e) => setStatus2A(e.target.value as typeof status2A)}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Belum Diverifikasi --</option>
                  <option value="Dapat diproses">Dapat diproses</option>
                  <option value="Dikembalikan untuk dilengkapi">Dikembalikan untuk dilengkapi</option>
                  <option value="Tidak dapat diproses">Tidak dapat diproses</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  disabled={!canEdit2A}
                  value={canEdit2A ? catatan2A : request.formulir2A?.catatan || ''}
                  onChange={(e) => setCatatan2A(e.target.value)}
                  placeholder="Catatan pemeriksaan fisik / kelengkapan"
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="text-xs text-slate-600 space-y-1">
                <p>Pengurus Barang,</p>
                <p className="font-semibold text-slate-900">Hj. AMINAH, SE</p>
                <p className="font-mono">NIP 197712102007012018</p>
                {request.formulir2A?.waktuVerifikasi && (
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Diverifikasi: {formatTanggalIndonesia(request.formulir2A.waktuVerifikasi)}
                  </p>
                )}
              </div>
              <SignaturePad
                label="Tanda Tangan Pengurus Barang"
                value={canEdit2A ? sig2A : request.formulir2A?.tandaTanganPengurusBarang}
                onChange={setSig2A}
                readOnly={!canEdit2A}
                compact
              />
            </div>

            {err2A && <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">{err2A}</div>}

            {canEdit2A && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading2A}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {loading2A ? 'Menyimpan...' : 'Simpan Verifikasi Bagian A'}
                </button>
              </div>
            )}
          </form>
        </section>

        {/* B. Persetujuan */}
        <section className="space-y-4 pt-6 border-t border-slate-200">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F294A]">B. Persetujuan — Diisi oleh Pejabat yang Berwenang</h4>
              <p className="text-xs text-slate-600">
                Kasubbag Umum dan Kepegawaian: HJ. NINA DELWINA, S.I.KOM &middot; NIP 198212042009032008
              </p>
            </div>
            {request.formulir2B && (
              <span className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{request.formulir2B.keputusan}</span>
              </span>
            )}
          </div>

          {!request.formulir2A || request.formulir2A.statusVerifikasi !== 'Dapat diproses' ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
              Bagian B menunggu hasil verifikasi Bagian A (Pengurus Barang) dengan status <strong>Dapat diproses</strong>.
            </div>
          ) : (
            <form onSubmit={handleSubmit2B} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Keputusan Persetujuan</label>
                  <select
                    disabled={!canEdit2B}
                    value={canEdit2B ? keputusan2B : request.formulir2B?.keputusan || ''}
                    onChange={(e) => setKeputusan2B(e.target.value as typeof keputusan2B)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md bg-white disabled:bg-slate-50"
                  >
                    <option value="">-- Pilih Keputusan --</option>
                    <option value="Disetujui">Disetujui</option>
                    <option value="Disetujui dengan Syarat">Disetujui dengan Syarat</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alasan Penolakan atau Catatan Persetujuan
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit2B}
                    value={canEdit2B ? alasan2B : request.formulir2B?.alasanAtauSyarat || ''}
                    onChange={(e) => setAlasan2B(e.target.value)}
                    placeholder="Tuliskan catatan persetujuan atau alasan penolakan"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-md disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div className="text-xs text-slate-600 space-y-1">
                  <p>Kasubbag Umum dan Kepegawaian,</p>
                  <p className="font-semibold text-slate-900">HJ. NINA DELWINA, S.I.KOM</p>
                  <p className="font-mono">NIP 198212042009032008</p>
                  {request.formulir2B?.waktuPersetujuan && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Disetujui: {formatTanggalIndonesia(request.formulir2B.waktuPersetujuan)}
                    </p>
                  )}
                </div>
                <SignaturePad
                  label="Tanda Tangan Kasubbag Umum dan Kepegawaian"
                  value={canEdit2B ? sig2B : request.formulir2B?.tandaTanganKasubbag}
                  onChange={setSig2B}
                  readOnly={!canEdit2B}
                  compact
                />
              </div>

              {err2B && <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800">{err2B}</div>}

              {canEdit2B && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={loading2B}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                  >
                    {loading2B ? 'Menyimpan...' : 'Simpan Persetujuan Bagian B'}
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
