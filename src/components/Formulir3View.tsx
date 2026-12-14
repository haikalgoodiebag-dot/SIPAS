import React, { useState } from 'react';
import { CheckCircle2, FileText, Lock, Printer, ShieldCheck } from 'lucide-react';
import { formatTanggalIndonesia, KETENTUAN_SURAT_IZIN_F3 } from '../constants/officialData';
import type { AuthUser, LoanRequest } from '../types';
import { apiFetch } from '../utils/api';
import { OfficialKopSurat } from './OfficialCrest';
import { FormPrintPreviewModal, PrintableFormulir3 } from './PrintableForms';
import { QrCodeStamp } from './QrCodeStamp';
import { SignaturePad } from './SignaturePad';

interface Formulir3ViewProps {
  user: AuthUser;
  request: LoanRequest;
  onUpdated: (updated: LoanRequest) => void;
  onOpenVerifyTte: (code?: string) => void;
}

export const Formulir3View: React.FC<Formulir3ViewProps> = ({
  user,
  request,
  onUpdated,
  onOpenVerifyTte,
}) => {
  const f3 = request.formulir3;
  const [parafPadValue, setParafPadValue] = useState('');
  const [parafLoading, setParafLoading] = useState(false);
  const [parafError, setParafError] = useState('');

  const [kadisMetode, setKadisMetode] = useState<'TTE' | 'Manual'>('TTE');
  const [kadisManualSig, setKadisManualSig] = useState('');
  const [kadisLoading, setKadisLoading] = useState(false);
  const [kadisError, setKadisError] = useState('');

  const [printVariant, setPrintVariant] = useState<'filled' | 'blank'>('filled');
  const [previewOpen, setPreviewOpen] = useState(false);

  const triggerPrint = (variant: 'filled' | 'blank') => {
    setPrintVariant(variant);
    setPreviewOpen(true);
  };

  if (!f3) {
    return (
      <>
        <FormPrintPreviewModal
          key={previewOpen ? `f3_locked_${request.id}` : 'f3_locked_closed'}
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          formNumber={3}
          request={request}
          initialVariant="blank"
        />
        <div className="print-sheet-only">
          <PrintableFormulir3 blank />
        </div>
        <div className="screen-only bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">Formulir 3 (Surat Ijin) Belum Terbit</h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Surat Ijin Penggunaan/Peminjaman Fasilitas Kantor diterbitkan secara berjenjang setelah Formulir 2B
            disetujui oleh Kasubbag Umum dan Kepegawaian.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => triggerPrint('blank')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Cetak Blangko Formulir 3 Kosong</span>
            </button>
          </div>
        </div>
      </>
    );
  }

  const inParafPhase = request.status === 'Disetujui (Proses Paraf & Pengesahan Surat Izin)';
  const canParafPB = inParafPhase && user.role === 'pengurus_barang' && !f3.parafPengurusBarang;
  const canParafKasubbag =
    inParafPhase && user.role === 'kasubbag_umpeg' && Boolean(f3.parafPengurusBarang) && !f3.parafKasubbagUmpeg;
  const canParafSekretaris =
    inParafPhase &&
    user.role === 'sekretaris' &&
    Boolean(f3.parafPengurusBarang) &&
    Boolean(f3.parafKasubbagUmpeg) &&
    !f3.parafSekretaris;

  const allParavesDone = Boolean(f3.parafPengurusBarang && f3.parafKasubbagUmpeg && f3.parafSekretaris);
  const canSignKadis = inParafPhase && user.role === 'kepala_dinas' && allParavesDone && !f3.pengesahanKepalaDinas;

  const submitParaf = async () => {
    setParafError('');
    if (!parafPadValue) {
      setParafError('Bubuhkan goresan paraf di layar terlebih dahulu.');
      return;
    }
    setParafLoading(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir3/paraf`, {
        method: 'POST',
        body: JSON.stringify({ parafDataUrl: parafPadValue }),
      });
      setParafPadValue('');
      onUpdated(data.request);
    } catch (err) {
      setParafError(err instanceof Error ? err.message : 'Gagal menyimpan paraf.');
    } finally {
      setParafLoading(false);
    }
  };

  const submitKadisPengesahan = async () => {
    setKadisError('');
    if (kadisMetode === 'Manual' && !kadisManualSig) {
      setKadisError('Bubuhkan tanda tangan manual di layar atau pilih metode TTE.');
      return;
    }
    setKadisLoading(true);
    try {
      const data = await apiFetch<{ request: LoanRequest }>(`/api/requests/${request.id}/formulir3/pengesahan`, {
        method: 'POST',
        body: JSON.stringify({
          metode: kadisMetode,
          ...(kadisMetode === 'Manual' ? { tandaTanganManualUrl: kadisManualSig } : {}),
        }),
      });
      onUpdated(data.request);
    } catch (err) {
      setKadisError(err instanceof Error ? err.message : 'Gagal mengesahkan Surat Izin.');
    } finally {
      setKadisLoading(false);
    }
  };

  const tte = f3.pengesahanKepalaDinas;

  return (
    <>
      <FormPrintPreviewModal
        key={previewOpen ? `f3_${printVariant}_${request.id}` : 'f3_closed'}
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        formNumber={3}
        request={request}
        initialVariant={printVariant}
      />

      <div className="print-sheet-only">
        <PrintableFormulir3 request={request} blank={printVariant === 'blank'} />
      </div>

      <div className="screen-only bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#0F294A]">
              Formulir 3 — Surat Ijin Penggunaan / Peminjaman Fasilitas Kantor
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Paraf berjenjang 3 pejabat di sisi kiri dan pengesahan Kepala Dinas (TTE / Manual) di sisi kanan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tte && (
              <button
                type="button"
                onClick={() => onOpenVerifyTte(tte.kodeVerifikasi)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F294A] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verifikasi Keaslian TTE</span>
              </button>
            )}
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

        {/* Official Letterhead */}
        <OfficialKopSurat />

        <div className="text-center font-serif text-slate-900 space-y-1">
          <h4 className="text-sm sm:text-base font-bold uppercase underline underline-offset-4">
            SURAT IJIN PENGGUNAAN/ PEMINJAMAN FASILITAS KANTOR
          </h4>
          <p className="text-xs sm:text-sm">
            Nomor : <span className="font-mono font-semibold">{f3.nomorSuratIzin}</span>
          </p>
        </div>

        <div className="font-serif text-xs sm:text-sm text-slate-900 space-y-4 leading-relaxed">
          <p>
            Berdasarkan surat permohonan peminjaman Barang Milik Daerah dari saudara nomor{' '}
            <span className="font-mono font-semibold">{request.nomorPermohonan}</span> tanggal{' '}
            <span className="tabular-nums">{formatTanggalIndonesia(request.formulir1.tanggalPengajuan, false)}</span>,
            dengan ini memberikan Surat Ijin Penggunaan/Peminjaman Fasilitas Kantor kepada :
          </p>

          <div className="border border-slate-200 rounded-md p-4 bg-slate-50/70">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <tbody>
                <tr>
                  <td className="py-1 w-48 text-slate-600 align-top">a. Nama / NIP</td>
                  <td className="py-1 font-semibold text-slate-900">
                    {request.formulir1.identitas.nama} (NIP.{' '}
                    <span className="font-mono">{request.formulir1.identitas.nip}</span>)
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">c. Jabatan / d. Unit Kerja</td>
                  <td className="py-1 text-slate-900">
                    {request.formulir1.identitas.jabatan} — {request.formulir1.identitas.unitKerja} Dinas Perpustakaan
                    dan Kearsipan
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">a. Nama &amp; Spesifikasi Barang</td>
                  <td className="py-1 font-semibold text-slate-900">
                    {request.formulir1.barang.namaSpesifikasiBarang}
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">b. NIBAR Ebmd / c. Jumlah / d. Kondisi</td>
                  <td className="py-1 text-slate-900">
                    <span className="font-mono">{request.formulir1.barang.nibarEbmd}</span> &middot;{' '}
                    {request.formulir1.barang.jumlahUnit} unit ({request.formulir1.barang.kondisi})
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">e. Keperluan / g. Lokasi</td>
                  <td className="py-1 text-slate-900">
                    {request.formulir1.barang.keperluan} ({request.formulir1.barang.lokasiPenggunaan})
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">f. Waktu/tanggal</td>
                  <td className="py-1 text-slate-900 tabular-nums">
                    {formatTanggalIndonesia(request.formulir1.barang.waktuMulai)} s.d.{' '}
                    {formatTanggalIndonesia(request.formulir1.barang.waktuSelesai)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1 text-slate-600 align-top">h. Keterangan / Syarat</td>
                  <td className="py-1 font-semibold text-slate-900">{f3.syaratKhusus}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <p className="font-semibold mb-1.5">
              Dengan ini memberikan ijin penggunaan/peminjaman fasilitas kantor tersebut diatas dengan ketentuan sebagai
              berikut :
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-xs sm:text-sm">
              <li>{KETENTUAN_SURAT_IZIN_F3[0]}</li>
              <li>{KETENTUAN_SURAT_IZIN_F3[1]}</li>
              <li>
                Pihak pengguna/peminjam bertanggungjawab penuh atas keamanan, perawatan, dan pengembalian fasilitas
                kantor tersebut dalam kondisi baik seperti semula, dan barang akan dikembalikan pada tanggal{' '}
                <strong className="tabular-nums">
                  {formatTanggalIndonesia(request.formulir1.barang.waktuSelesai, false)}
                </strong>
                ;
              </li>
              <li>{KETENTUAN_SURAT_IZIN_F3[3]}</li>
              <li>{KETENTUAN_SURAT_IZIN_F3[4]}</li>
            </ol>
          </div>

          <p>
            Demikian surat ini disampaikan dan digunakan dengan baik sesuai dengan ketentuan yang berlaku, terima kasih.
          </p>
        </div>

        {/* Bottom Split: Left Paraf Table (Sekretaris, Kasubbag Umpeg, Pengurus Barang) + Right Kepala Dinas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-200">
          <div className="lg:col-span-6 space-y-3">
            <p className="text-xs font-bold text-[#0F294A] uppercase tracking-wide">
              Paraf Berjenjang (Tahap 1: Pengurus Barang &rarr; Tahap 2: Kasubbag Umpeg &rarr; Tahap 3: Sekretaris)
            </p>
            <div className="border border-slate-300 rounded-md overflow-hidden">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-700">
                    <th className="py-2 px-2.5 text-left font-semibold">Jabatan</th>
                    <th className="py-2 px-2.5 text-left font-semibold">Pejabat</th>
                    <th className="py-2 px-2.5 text-center font-semibold w-28">Paraf</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2.5 px-2.5 font-medium text-slate-800">Sekretaris (Tahap 3)</td>
                    <td className="py-2.5 px-2.5 text-slate-700">
                      Dra. Hj. Norhayati, M.AP
                      {f3.parafSekretaris && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {formatTanggalIndonesia(f3.parafSekretaris.waktu)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center">
                      {f3.parafSekretaris ? (
                        <img
                          src={f3.parafSekretaris.parafDataUrl}
                          alt="Paraf Sekretaris"
                          referrerPolicy="no-referrer"
                          className="h-10 mx-auto object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">Menunggu</span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-2.5 font-medium text-slate-800">Kasubbag Umpeg (Tahap 2)</td>
                    <td className="py-2.5 px-2.5 text-slate-700">
                      HJ. NINA DELWINA, S.I.KOM
                      {f3.parafKasubbagUmpeg && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {formatTanggalIndonesia(f3.parafKasubbagUmpeg.waktu)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center">
                      {f3.parafKasubbagUmpeg ? (
                        <img
                          src={f3.parafKasubbagUmpeg.parafDataUrl}
                          alt="Paraf Kasubbag Umpeg"
                          referrerPolicy="no-referrer"
                          className="h-10 mx-auto object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">Menunggu</span>
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-2.5 font-medium text-slate-800">Pengurus Barang (Tahap 1)</td>
                    <td className="py-2.5 px-2.5 text-slate-700">
                      Hj. AMINAH, SE
                      {f3.parafPengurusBarang && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {formatTanggalIndonesia(f3.parafPengurusBarang.waktu)}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center">
                      {f3.parafPengurusBarang ? (
                        <img
                          src={f3.parafPengurusBarang.parafDataUrl}
                          alt="Paraf Pengurus Barang"
                          referrerPolicy="no-referrer"
                          className="h-10 mx-auto object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">Menunggu</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {(canParafPB || canParafKasubbag || canParafSekretaris) && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
                <p className="text-xs font-bold text-[#0F294A]">
                  {canParafPB && 'Tindakan Anda: Bubuhkan Paraf Tahap 1 (Pengurus Barang)'}
                  {canParafKasubbag && 'Tindakan Anda: Bubuhkan Paraf Tahap 2 (Kasubbag Umum & Kepegawaian)'}
                  {canParafSekretaris && 'Tindakan Anda: Bubuhkan Paraf Tahap 3 (Sekretaris Dinas)'}
                </p>
                <SignaturePad
                  label="Goresan Paraf di Layar"
                  value={parafPadValue}
                  onChange={setParafPadValue}
                  compact
                />
                {parafError && <p className="text-xs text-red-700">{parafError}</p>}
                <button
                  type="button"
                  onClick={submitParaf}
                  disabled={parafLoading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {parafLoading ? 'Menyimpan Paraf...' : 'Simpan Paraf Resmi'}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between">
            <div className="border border-slate-200 rounded-md p-4 bg-white space-y-3 font-serif">
              <div className="text-xs text-slate-700 space-y-0.5">
                <p>Banjarmasin, {tte ? formatTanggalIndonesia(tte.waktuPengesahan, false) : '(Menunggu Pengesahan)'}</p>
                <p className="font-bold text-slate-900 pt-1">Kepala Dinas Perpustakaan dan Kearsipan,</p>
              </div>

              {tte ? (
                <div className="space-y-3 pt-1">
                  {tte.metode === 'TTE' ? (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 border border-slate-200 rounded-md p-3 bg-slate-50">
                      <QrCodeStamp value={tte.qrPayload} size={92} caption={tte.kodeVerifikasi} />
                      <div className="font-sans space-y-1 text-[11px] flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Ditandatangani Secara Elektronik (TTE)</span>
                        </div>
                        <p className="text-slate-600 leading-snug">{tte.catatanKeaslian}</p>
                        <p className="font-mono text-[10px] text-slate-500 break-all">
                          SHA-256: {tte.hashSha256}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {tte.tandaTanganManualUrl && (
                        <img
                          src={tte.tandaTanganManualUrl}
                          alt="Tanda Tangan Kepala Dinas"
                          referrerPolicy="no-referrer"
                          className="h-24 object-contain"
                        />
                      )}
                      <div className="font-sans text-[10px] font-mono text-slate-500">
                        Kode Verifikasi: {tte.kodeVerifikasi} &middot; SHA-256: {tte.hashSha256.slice(0, 24)}...
                      </div>
                    </div>
                  )}

                  <div className="pt-1">
                    <p className="font-bold text-sm text-slate-900 underline underline-offset-4">
                      {tte.namaKepalaDinas}
                    </p>
                    <p className="font-mono text-xs text-slate-700 mt-0.5">NIP {tte.nipKepalaDinas}</p>
                  </div>
                </div>
              ) : (
                <div className="py-6 text-xs text-slate-500 font-sans">
                  {allParavesDone
                    ? 'Seluruh 3 paraf berjenjang telah lengkap. Menunggu pengesahan akhir Kepala Dinas.'
                    : 'Menunggu kelengkapan paraf Pengurus Barang, Kasubbag Umpeg, dan Sekretaris.'}
                  <div className="pt-4 font-serif text-slate-900">
                    <p className="font-bold text-sm">WINDIASTI KARTIKA, ST.,MT</p>
                    <p className="font-mono text-xs text-slate-700">NIP 196906081997032006</p>
                  </div>
                </div>
              )}
            </div>

            {canSignKadis && (
              <div className="mt-4 bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
                <p className="text-xs font-bold text-[#0F294A]">Pengesahan Akhir Kepala Dinas</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKadisMetode('TTE')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                      kadisMetode === 'TTE'
                        ? 'bg-[#0F294A] text-white border-[#0F294A]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Tanda Tangan Elektronik (TTE + QR + SHA-256)
                  </button>
                  <button
                    type="button"
                    onClick={() => setKadisMetode('Manual')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                      kadisMetode === 'Manual'
                        ? 'bg-[#0F294A] text-white border-[#0F294A]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Tanda Tangan Layar Manual
                  </button>
                </div>

                {kadisMetode === 'Manual' && (
                  <SignaturePad
                    label="Tanda Tangan Layar Kepala Dinas"
                    value={kadisManualSig}
                    onChange={setKadisManualSig}
                    compact
                  />
                )}

                {kadisError && <p className="text-xs text-red-700">{kadisError}</p>}

                <button
                  type="button"
                  onClick={submitKadisPengesahan}
                  disabled={kadisLoading}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {kadisLoading
                    ? 'Menerbitkan Surat Izin...'
                    : kadisMetode === 'TTE'
                      ? 'Sahkan dengan TTE & Terbitkan Surat Izin'
                      : 'Sahkan dengan Tanda Tangan Layar & Terbitkan Surat Izin'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
