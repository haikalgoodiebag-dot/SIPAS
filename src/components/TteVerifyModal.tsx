import React, { useState } from 'react';
import { CheckCircle2, QrCode, Search, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { formatTanggalIndonesia } from '../constants/officialData';
import type { TteVerificationResult } from '../types';
import { apiFetch } from '../utils/api';
import { OfficialKopSurat } from './OfficialCrest';

interface TteVerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
}

export const TteVerifyModal: React.FC<TteVerifyModalProps> = ({ isOpen, onClose, initialQuery = '' }) => {
  const [mode, setMode] = useState<'code' | 'hash' | 'qr'>('code');
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TteVerificationResult | null>(null);

  if (!isOpen) return null;

  const runVerify = async (overrideQuery?: string, overrideMode?: 'code' | 'hash' | 'qr') => {
    const activeMode = overrideMode || mode;
    const value = (overrideQuery !== undefined ? overrideQuery : queryInput).trim();
    if (!value) {
      setError('Masukkan kode verifikasi, sidik SHA-256, atau payload QR Code terlebih dahulu.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    try {
      const paramKey = activeMode === 'hash' ? 'hash' : activeMode === 'qr' ? 'qr' : 'code';
      const data = await apiFetch<TteVerificationResult>(
        `/api/public/verify-tte?${paramKey}=${encodeURIComponent(value)}`
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi dokumen.');
    } finally {
      setLoading(false);
    }
  };

  const handleSampleVerify = () => {
    const sample = 'TTE-DISPERSIP-2026-001A';
    setMode('code');
    setQueryInput(sample);
    void runVerify(sample, 'code');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F294A]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Verifikasi Keaslian TTE &amp; Surat Izin</h2>
              <p className="text-xs text-slate-600">
                Validasi dokumen resmi Dinas Perpustakaan dan Kearsipan Kota Banjarmasin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal verifikasi"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setMode('code')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'code' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kode Verifikasi TTE
            </button>
            <button
              type="button"
              onClick={() => setMode('hash')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'hash' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sidik Hash SHA-256
            </button>
            <button
              type="button"
              onClick={() => setMode('qr')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pindai / Payload QR Code
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runVerify();
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-semibold text-slate-700">
              {mode === 'code' && 'Masukkan Kode Verifikasi TTE (contoh: TTE-DISPERSIP-2026-001A)'}
              {mode === 'hash' && 'Masukkan Sidik Hash SHA-256 (64 karakter heksadesimal)'}
              {mode === 'qr' && 'Tempel Hasil Pindai QR Code (contoh: SIPAS-TTE|TTE-DISPERSIP-2026-001A|001/PINJAM/XII/2026)'}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={
                  mode === 'code'
                    ? 'TTE-DISPERSIP-2026-001A'
                    : mode === 'hash'
                      ? 'Tempel 64 karakter SHA-256...'
                      : 'SIPAS-TTE|TTE-DISPERSIP-2026-001A|...'
                }
                className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F294A]/20 focus:border-[#0F294A]"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {mode === 'qr' ? <QrCode className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                <span>{loading ? 'Memeriksa...' : 'Verifikasi Dokumen'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <span>Uji coba cepat dengan Surat Izin nomor 001/PINJAM/XII/2026:</span>
              <button
                type="button"
                onClick={handleSampleVerify}
                className="font-semibold text-[#0F294A] hover:underline whitespace-nowrap cursor-pointer"
              >
                Gunakan Kode Contoh
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 border border-red-200 bg-red-50 rounded-md text-xs text-red-800 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div
              className={`border rounded-md p-5 space-y-4 ${
                result.valid ? 'border-emerald-300 bg-emerald-50/40' : 'border-red-300 bg-red-50/40'
              }`}
            >
              <div className="flex items-start gap-3">
                {result.valid ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <h3 className={`text-sm font-bold ${result.valid ? 'text-emerald-900' : 'text-red-900'}`}>
                    {result.valid ? 'Dokumen Resmi Terverifikasi' : 'Verifikasi Gagal'}
                  </h3>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed">{result.message}</p>
                </div>
              </div>

              {result.valid && result.data && (
                <div className="bg-white border border-slate-200 rounded-md p-4 space-y-4">
                  <OfficialKopSurat subtitle="Ringkasan Pengesahan Elektronik (TTE)" />
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Nomor Surat Izin</dt>
                      <dd className="font-mono font-semibold text-slate-900 mt-0.5">{result.data.nomorSuratIzin}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Kode Verifikasi</dt>
                      <dd className="font-mono font-semibold text-slate-900 mt-0.5">{result.data.kodeVerifikasi}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Penandatangan</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {result.data.namaKepalaDinas} (NIP {result.data.nipKepalaDinas})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Waktu Pengesahan ({result.data.metode})</dt>
                      <dd className="text-slate-900 mt-0.5 tabular-nums">
                        {formatTanggalIndonesia(result.data.waktuPengesahan)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Unit Pemohon</dt>
                      <dd className="text-slate-900 mt-0.5">{result.data.unitPemohon}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Barang / Fasilitas BMD</dt>
                      <dd className="text-slate-900 mt-0.5">
                        {result.data.namaBarang} ({result.data.jumlahUnit} unit &middot; NIBAR{' '}
                        <span className="font-mono">{result.data.nibarEbmd}</span>)
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Sidik Hash SHA-256</dt>
                      <dd className="font-mono text-[11px] text-slate-800 break-all bg-slate-50 border border-slate-200 rounded p-2 mt-1">
                        {result.data.hashSha256}
                      </dd>
                    </div>
                    <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                      <p className="text-[11px] text-slate-600 italic">{result.data.catatanKeaslian}</p>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
