import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import {
  formatTanggalIndonesia,
  KETENTUAN_SURAT_IZIN_F3,
  PERNYATAAN_KOMITMEN_F1,
  UNSUR_PEMERIKSAAN_F2A,
} from '../constants/officialData';
import type { LoanRequest } from '../types';
import { downloadFormPdf } from '../utils/pdfForms';
import { OfficialKopSurat } from './OfficialCrest';
import { QrCodeStamp } from './QrCodeStamp';

const DOTS = '............................................................';
const SHORT_DOTS = '..........................';

const CheckBoxGlyph: React.FC<{ checked?: boolean }> = ({ checked }) => (
  <span
    className="inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-900 text-[10px] leading-none font-bold mr-1 align-middle"
    aria-hidden="true"
  >
    {checked ? '✓' : ''}
  </span>
);

export const PrintableFormulir1: React.FC<{ request?: LoanRequest | null; blank?: boolean }> = ({
  request,
  blank = false,
}) => {
  const f1 = !blank ? request?.formulir1 : undefined;
  const ext = f1?.eksternal?.isExternal ? f1.eksternal : undefined;
  const nomor = !blank && request?.nomorPermohonan ? request.nomorPermohonan : SHORT_DOTS;
  const tgl = f1?.tanggalPengajuan
    ? formatTanggalIndonesia(f1.tanggalPengajuan, false)
    : '......................... 2026';

  const waktuLabel = f1
    ? `${formatTanggalIndonesia(f1.barang.waktuMulai)} s.d. ${formatTanggalIndonesia(f1.barang.waktuSelesai)}`
    : DOTS;

  return (
    <div className="bg-white text-black font-serif text-[12.5px] leading-snug space-y-3.5 p-2 sm:p-4">
      <div className="text-center space-y-0.5">
        <h2 className="text-[14px] font-bold uppercase tracking-wide">
          FORMULIR PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR
        </h2>
        <p>
          Nomor : <span className={f1 ? 'font-mono font-semibold' : ''}>{nomor}</span>
        </p>
        {ext && (
          <p className="text-[11px] font-sans font-semibold uppercase tracking-wide text-slate-700">
            Pemohon Luar Instansi / Kolaborasi Publik
          </p>
        )}
      </div>

      <div className="pt-1 space-y-0.5">
        <p>Kepada yth.</p>
        <p>Kepala Dinas Perpustakaan dan Kearsipan</p>
        <p>c.q. Kasubbag Umum Kepegawaian</p>
        <p>Dinas Perpustakaan dan Kearsipan</p>
        <p>di -</p>
        <p className="pl-6">tempat</p>
      </div>

      <div className="space-y-1.5">
        <p>Dengan hormat, saya yang bertanda tangan dibawah ini :</p>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className="w-48 pl-4 py-0.5 align-top">a. Nama</td>
              <td className="w-4 py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.identitas.nama || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">{ext ? 'b. NIK / No. Identitas' : 'b. NIP'}</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5 font-mono text-[12px]">{f1?.identitas.nip || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">c. Jabatan</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.identitas.jabatan || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">{ext ? 'd. Lembaga / Instansi' : 'd. Unit Kerja'}</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.identitas.unitKerja || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">e. Nomor WA</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5 font-mono text-[12px]">{f1?.identitas.nomorWa || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">
                {ext ? 'f. Pimpinan Lembaga' : 'f. Nama Atasan Langsung'}
              </td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.identitas.namaAtasanLangsung || DOTS}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {ext && (
        <div className="space-y-1.5 border border-black/70 p-2.5">
          <p className="font-semibold">Rincian Lembaga &amp; Surat Permohonan (Luar Instansi):</p>
          <table className="w-full border-collapse text-[12px]">
            <tbody>
              <tr>
                <td className="w-48 pl-2 py-0.5 align-top">Nama Lembaga / Komunitas</td>
                <td className="w-4 py-0.5 align-top">:</td>
                <td className="py-0.5 font-semibold">{ext.namaLembaga}</td>
              </tr>
              <tr>
                <td className="pl-2 py-0.5 align-top">Alamat / Kontak</td>
                <td className="py-0.5 align-top">:</td>
                <td className="py-0.5">{ext.alamatLembaga}</td>
              </tr>
              <tr>
                <td className="pl-2 py-0.5 align-top">Nomor Surat Resmi</td>
                <td className="py-0.5 align-top">:</td>
                <td className="py-0.5 font-mono">{ext.nomorSuratPermohonan || '-'}</td>
              </tr>
              <tr>
                <td className="pl-2 py-0.5 align-top">Perihal Surat</td>
                <td className="py-0.5 align-top">:</td>
                <td className="py-0.5">{ext.perihalSurat}</td>
              </tr>
              <tr>
                <td className="pl-2 py-0.5 align-top">Jumlah &amp; Unsur Peserta</td>
                <td className="py-0.5 align-top">:</td>
                <td className="py-0.5">{ext.jumlahPeserta || '-'}</td>
              </tr>
              <tr>
                <td className="pl-2 py-0.5 align-top">Lampiran Berkas</td>
                <td className="py-0.5 align-top">:</td>
                <td className="py-0.5">{ext.lampiranKeterangan || '-'}</td>
              </tr>
              {ext.rundownRingkas && ext.rundownRingkas !== '-' && (
                <tr>
                  <td className="pl-2 py-0.5 align-top">Ringkasan Rundown</td>
                  <td className="py-0.5 align-top">:</td>
                  <td className="py-0.5 whitespace-pre-line">{ext.rundownRingkas}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="space-y-1.5">
        <p>Mengajukan permohonan penggunaan/ peminjaman fasilitas kantor dengan rincian sebagai berikut :</p>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className="w-56 pl-4 py-0.5 align-top">a. Nama dan Spesifikasi Barang</td>
              <td className="w-4 py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.namaSpesifikasiBarang || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">b. NIBAR Ebmd</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5 font-mono text-[12px]">{f1?.barang.nibarEbmd || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">c. Jumlah unit</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1 ? `${f1.barang.jumlahUnit} unit` : DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">d. Kondisi</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.kondisi || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">e. Keperluan</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.keperluan || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">f. Waktu/tanggal</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{waktuLabel}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">g. Lokasi</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.lokasiPenggunaan || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">h. Keterangan</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1 ? f1.barang.keterangan || '-' : DOTS}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="space-y-1.5 print-break-inside-avoid">
        <p>Dengan menandatangani formulir ini, saya menyatakan berkomitmen penuh untuk :</p>
        <ol className="list-decimal pl-5 space-y-1 text-[12px]">
          {PERNYATAAN_KOMITMEN_F1.map((teks, idx) => (
            <li key={idx}>
              {f1 && <CheckBoxGlyph checked={Boolean(f1.komitmenDicentang[idx])} />}
              {teks}
            </li>
          ))}
        </ol>
      </div>

      <p>
        Demikian surat permohonan peminjaman ini disampaikan, atas pertimbangannya diucapkan terima kasih.
      </p>

      <div className="flex justify-end pt-3 print-break-inside-avoid">
        <div className="w-64 text-center space-y-1">
          <p>Banjarmasin, {tgl}</p>
          <p>{ext ? `Pemohon (${ext.namaLembaga})` : 'Pemohon'}</p>
          <div className="h-20 flex items-center justify-center">
            {f1?.tandaTanganPemohon ? (
              <img
                src={f1.tandaTanganPemohon}
                alt="Tanda tangan pemohon"
                referrerPolicy="no-referrer"
                className="max-h-18 object-contain"
              />
            ) : null}
          </div>
          <p className="font-semibold">
            {f1?.identitas.nama ? `(${f1.identitas.nama})` : '(nama lengkap)'}
          </p>
          {f1?.identitas.nip && f1.identitas.nip !== '-' && (
            <p className="text-[11px] font-mono">NIP {f1.identitas.nip}</p>
          )}
        </div>
      </div>
    </div>
  );
};

export const PrintableFormulir2: React.FC<{ request?: LoanRequest | null; blank?: boolean }> = ({
  request,
  blank = false,
}) => {
  const f2A = !blank ? request?.formulir2A : undefined;
  const f2B = !blank ? request?.formulir2B : undefined;

  return (
    <div className="bg-white text-black font-serif text-[12.5px] leading-snug space-y-5 p-2 sm:p-4">
      <div className="text-center space-y-0.5">
        <h2 className="text-[14px] font-bold uppercase">FORMULIR VERIFIKASI DAN PERSETUJUAN</h2>
        <p className="text-[13px] font-bold uppercase">PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR</p>
        {!blank && request?.nomorPermohonan && (
          <p className="text-[12px]">
            Nomor Permohonan: <span className="font-mono font-semibold">{request.nomorPermohonan}</span>
          </p>
        )}
      </div>

      {/* A. Verifikasi */}
      <div className="space-y-2.5">
        <p className="font-semibold">A. &nbsp; Verifikasi</p>
        <p className="pl-5 text-[12px]">Diisi oleh Pengurus Barang</p>

        <div className="pl-5">
          <table className="w-full border-collapse border border-black text-[12px]">
            <thead>
              <tr>
                <th className="border border-black py-1.5 px-2.5 text-center font-semibold">Unsur Verifikasi</th>
                <th className="border border-black py-1.5 px-2.5 text-center font-semibold w-40" colSpan={2}>
                  Hasil
                </th>
              </tr>
            </thead>
            <tbody>
              {UNSUR_PEMERIKSAAN_F2A.map((uraian, idx) => {
                const hasil = f2A?.pemeriksaan[idx]?.hasil;
                return (
                  <tr key={idx}>
                    <td className="border border-black py-1.5 px-2.5">{uraian}</td>
                    <td className="border border-black py-1.5 px-2 w-20 text-center whitespace-nowrap">
                      <CheckBoxGlyph checked={hasil === 'Ya'} /> Ya
                    </td>
                    <td className="border border-black py-1.5 px-2 w-20 text-center whitespace-nowrap">
                      <CheckBoxGlyph checked={hasil === 'Tidak'} /> Tidak
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pl-5 space-y-1 pt-1">
          <p>
            Catatan:{' '}
            <span>{f2A ? f2A.catatan || '-' : '........................................................................'}</span>
          </p>
          <p className="pt-1 font-semibold">Status Verifikasi:</p>
          <div className="space-y-1 pl-1">
            <div>
              <CheckBoxGlyph checked={f2A?.statusVerifikasi === 'Dapat diproses'} /> Dapat diproses
            </div>
            <div>
              <CheckBoxGlyph checked={f2A?.statusVerifikasi === 'Dikembalikan untuk dilengkapi'} /> Dikembalikan untuk
              dilengkapi
            </div>
            <div>
              <CheckBoxGlyph checked={f2A?.statusVerifikasi === 'Tidak dapat diproses'} /> Tidak dapat diproses
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 print-break-inside-avoid">
          <div className="w-64 text-left space-y-0.5">
            <p>
              Banjarmasin,{' '}
              {f2A?.waktuVerifikasi
                ? formatTanggalIndonesia(f2A.waktuVerifikasi, false)
                : '..............................'}
            </p>
            <p>Pengurus Barang</p>
            <div className="h-16 flex items-center">
              {f2A?.tandaTanganPengurusBarang && (
                <img
                  src={f2A.tandaTanganPengurusBarang}
                  alt="TTD Pengurus Barang"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold underline underline-offset-2">Hj. AMINAH, SE</p>
            <p className="font-mono text-[11.5px]">NIP 197712102007012018</p>
          </div>
        </div>
      </div>

      {/* B. Persetujuan */}
      <div className="space-y-2.5 pt-2 print-break-inside-avoid">
        <p className="font-semibold">B. &nbsp; Persetujuan</p>
        <p className="pl-5 text-[12px]">Diisi oleh Pejabat yang Berwenang</p>

        <div className="pl-5 space-y-1">
          <div>
            <CheckBoxGlyph checked={f2B?.keputusan === 'Disetujui'} /> Disetujui
          </div>
          <div>
            <CheckBoxGlyph checked={f2B?.keputusan === 'Disetujui dengan Syarat'} /> Disetujui dengan Syarat
          </div>
          <div>
            <CheckBoxGlyph checked={f2B?.keputusan === 'Ditolak'} /> Ditolak
          </div>
        </div>

        <div className="pl-5 pt-1 space-y-1">
          <p>Alasan Penolakan atau Catatan Persetujuan:</p>
          <p className="min-h-[24px]">
            {f2B
              ? f2B.alasanAtauSyarat || '-'
              : '........................................................................................'}
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <div className="w-64 text-left space-y-0.5">
            <p>
              Banjarmasin,{' '}
              {f2B?.waktuPersetujuan
                ? formatTanggalIndonesia(f2B.waktuPersetujuan, false)
                : '..............................'}
            </p>
            <p>Kasubbag Umum dan Kepegawaian</p>
            <div className="h-16 flex items-center">
              {f2B?.tandaTanganKasubbag && (
                <img
                  src={f2B.tandaTanganKasubbag}
                  alt="TTD Kasubbag"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold underline underline-offset-2">HJ. NINA DELWINA, S.I.KOM</p>
            <p className="font-mono text-[11.5px]">NIP 198212042009032008</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PrintableFormulir3: React.FC<{ request?: LoanRequest | null; blank?: boolean }> = ({
  request,
  blank = false,
}) => {
  const f1 = !blank ? request?.formulir1 : undefined;
  const f3 = !blank ? request?.formulir3 : undefined;
  const tte = f3?.pengesahanKepalaDinas;

  const nomorSurat = f3?.nomorSuratIzin || SHORT_DOTS;
  const nomorPermohonan = !blank && request?.nomorPermohonan ? request.nomorPermohonan : '................';
  const tanggalPermohonan = f1?.tanggalPengajuan
    ? formatTanggalIndonesia(f1.tanggalPengajuan, false)
    : '..............................';
  const tanggalKembali = f1?.barang.waktuSelesai
    ? formatTanggalIndonesia(f1.barang.waktuSelesai, false)
    : '..............................';
  const tanggalPenetapan = tte?.waktuPengesahan
    ? formatTanggalIndonesia(tte.waktuPengesahan, false)
    : '......................... 2026';

  const waktuLabel = f1
    ? `${formatTanggalIndonesia(f1.barang.waktuMulai)} s.d. ${formatTanggalIndonesia(f1.barang.waktuSelesai)}`
    : DOTS;

  return (
    <div className="bg-white text-black font-serif text-[12px] leading-snug space-y-3 p-2 sm:p-4">
      <OfficialKopSurat />

      <div className="text-center space-y-0.5">
        <h2 className="text-[13.5px] font-bold uppercase underline underline-offset-4">
          SURAT IJIN PENGGUNAAN/ PEMINJAMAN FASILITAS KANTOR
        </h2>
        <p>
          Nomor : <span className={f3 ? 'font-mono font-semibold' : ''}>{nomorSurat}</span>
        </p>
      </div>

      <p className="pt-1">
        Berdasarkan surat permohonan peminjaman Barang Milik Daerah dari saudara nomor{' '}
        <span className={!blank ? 'font-mono font-semibold' : ''}>{nomorPermohonan}</span> tanggal{' '}
        <span>{tanggalPermohonan}</span>, dengan ini memberikan Surat Ijin Penggunaan/Peminjaman Fasilitas Kantor
        kepada :
      </p>

      <table className="w-full border-collapse">
        <tbody>
          <tr>
            <td className="w-44 pl-4 py-0.5 align-top">a. Nama</td>
            <td className="w-4 py-0.5 align-top">:</td>
            <td className="py-0.5">{f1?.identitas.nama || DOTS}</td>
          </tr>
          <tr>
            <td className="pl-4 py-0.5 align-top">
              {f1?.eksternal?.isExternal ? 'b. NIK / No. Identitas' : 'b. NIP'}
            </td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 font-mono text-[11.5px]">{f1?.identitas.nip || DOTS}</td>
          </tr>
          <tr>
            <td className="pl-4 py-0.5 align-top">c. Jabatan</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5">{f1?.identitas.jabatan || DOTS}</td>
          </tr>
          <tr>
            <td className="pl-4 py-0.5 align-top">
              {f1?.eksternal?.isExternal ? 'd. Lembaga / Instansi' : 'd. Unit Kerja'}
            </td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5">
              {f1?.eksternal?.isExternal
                ? `${f1.identitas.unitKerja} (Pemohon Luar Instansi)`
                : f1?.identitas.unitKerja
                  ? `${f1.identitas.unitKerja} — Dinas Perpustakaan dan Kearsipan`
                  : `${SHORT_DOTS} Dinas Perpustakaan dan Kearsipan`}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="space-y-1">
        <p>dengan rincian sebagai berikut :</p>
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className="w-52 pl-4 py-0.5 align-top">a. Nama dan Spesifikasi Barang</td>
              <td className="w-4 py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.namaSpesifikasiBarang || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">b. NIBAR Ebmd</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5 font-mono text-[11.5px]">{f1?.barang.nibarEbmd || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">c. Jumlah unit</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1 ? `${f1.barang.jumlahUnit} unit` : DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">d. Kondisi</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.kondisi || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">e. Keperluan</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.keperluan || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">f. Waktu/tanggal</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{waktuLabel}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">g. Lokasi</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">{f1?.barang.lokasiPenggunaan || DOTS}</td>
            </tr>
            <tr>
              <td className="pl-4 py-0.5 align-top">h. Keterangan</td>
              <td className="py-0.5 align-top">:</td>
              <td className="py-0.5">
                {f3?.syaratKhusus ? `${f3.syaratKhusus}` : f1 ? f1.barang.keterangan || '-' : DOTS}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="space-y-1 print-break-inside-avoid">
        <p>Dengan ini memberikan ijin penggunaan/peminjaman fasilitas kantor tersebut diatas dengan ketentuan sebagai berikut :</p>
        <ol className="list-decimal pl-5 space-y-0.5 text-[11.5px]">
          <li>{KETENTUAN_SURAT_IZIN_F3[0]}</li>
          <li>{KETENTUAN_SURAT_IZIN_F3[1]}</li>
          <li>
            Pihak pengguna/peminjam bertanggungjawab penuh atas keamanan, perawatan, dan pengembalian fasilitas kantor
            tersebut dalam kondisi baik seperti semula, dan barang akan dikembalikan pada tanggal{' '}
            <span>{tanggalKembali}</span>;
          </li>
          <li>{KETENTUAN_SURAT_IZIN_F3[3]}</li>
          <li>{KETENTUAN_SURAT_IZIN_F3[4]}</li>
        </ol>
      </div>

      <p>Demikian surat ini disampaikan dan digunakan dengan baik sesuai dengan ketentuan yang berlaku, terima kasih.</p>

      <div className="grid grid-cols-12 gap-4 pt-3 items-end print-break-inside-avoid">
        {/* Left: Paraf table matching attachment */}
        <div className="col-span-6">
          <table className="w-full max-w-[270px] border-collapse border border-black text-[11px]">
            <thead>
              <tr>
                <th colSpan={2} className="border border-black py-1 px-2 text-center font-semibold">
                  Paraf
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black py-1.5 px-2 w-32">Sekretaris</td>
                <td className="border border-black py-1 px-2 h-8 text-center">
                  {f3?.parafSekretaris && (
                    <img
                      src={f3.parafSekretaris.parafDataUrl}
                      alt="Paraf Sekretaris"
                      referrerPolicy="no-referrer"
                      className="h-6 mx-auto object-contain"
                    />
                  )}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1.5 px-2">Kasubbag Umpeg</td>
                <td className="border border-black py-1 px-2 h-8 text-center">
                  {f3?.parafKasubbagUmpeg && (
                    <img
                      src={f3.parafKasubbagUmpeg.parafDataUrl}
                      alt="Paraf Kasubbag Umpeg"
                      referrerPolicy="no-referrer"
                      className="h-6 mx-auto object-contain"
                    />
                  )}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1.5 px-2">Pengurus Barang</td>
                <td className="border border-black py-1 px-2 h-8 text-center">
                  {f3?.parafPengurusBarang && (
                    <img
                      src={f3.parafPengurusBarang.parafDataUrl}
                      alt="Paraf Pengurus Barang"
                      referrerPolicy="no-referrer"
                      className="h-6 mx-auto object-contain"
                    />
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Right: Kepala Dinas Signature / TTE */}
        <div className="col-span-6 flex justify-end">
          <div className="w-72 text-left space-y-0.5">
            <p>Banjarmasin, {tanggalPenetapan}</p>
            <p>Kepala Dinas Perpustakaan dan Kearsipan</p>
            <div className="py-2 min-h-[76px]">
              {tte ? (
                tte.metode === 'TTE' ? (
                  <div className="flex items-center gap-2.5 border border-slate-400 rounded p-1.5 bg-slate-50 font-sans">
                    <QrCodeStamp value={tte.qrPayload} size={64} />
                    <div className="text-[9px] leading-tight">
                      <p className="font-bold text-slate-900">Ditandatangani Elektronik (TTE)</p>
                      <p className="font-mono text-slate-700 mt-0.5">{tte.kodeVerifikasi}</p>
                      <p className="font-mono text-slate-500 break-all mt-0.5">
                        SHA-256: {tte.hashSha256.slice(0, 20)}...
                      </p>
                    </div>
                  </div>
                ) : tte.tandaTanganManualUrl ? (
                  <img
                    src={tte.tandaTanganManualUrl}
                    alt="Tanda Tangan Kepala Dinas"
                    referrerPolicy="no-referrer"
                    className="h-16 object-contain"
                  />
                ) : null
              ) : null}
            </div>
            <p className="font-bold underline underline-offset-2">WINDIASTI KARTIKA, ST.,MT</p>
            <p className="font-mono text-[11.5px]">NIP 196906081997032006</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PrintableFormulir4: React.FC<{ request?: LoanRequest | null; blank?: boolean }> = ({
  request,
  blank = false,
}) => {
  const f1 = !blank ? request?.formulir1 : undefined;
  const f4A = !blank ? request?.formulir4A : undefined;
  const f4B = !blank ? request?.formulir4B : undefined;

  return (
    <div className="bg-white text-black font-serif text-[12px] leading-snug space-y-5 p-2 sm:p-4">
      <div className="text-center space-y-0.5">
        <h2 className="text-[14px] font-bold uppercase">FORMULIR SERAH TERIMA DAN PENGEMBALIAN</h2>
        <p className="text-[13px] font-bold uppercase">PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR</p>
      </div>

      {/* A. SERAH TERIMA FASILITAS */}
      <div className="space-y-2.5">
        <p className="font-semibold">A. &nbsp; SERAH TERIMA FASILITAS</p>
        <p className="pl-5 text-[11.5px]">Diisi pada saat fasilitas diserahkan</p>

        <div className="pl-5">
          <table className="w-full border-collapse border border-black text-[12px]">
            <tbody>
              <tr>
                <td className="border border-black py-1 px-2.5 w-52">Nomor Permohonan</td>
                <td className="border border-black py-1 px-2.5 font-mono">
                  {!blank && request?.nomorPermohonan ? request.nomorPermohonan : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Tanggal/Jam Serah Terima</td>
                <td className="border border-black py-1 px-2.5">
                  {f4A?.waktuSerahTerima ? formatTanggalIndonesia(f4A.waktuSerahTerima) : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Nama Pengurus Barang</td>
                <td className="border border-black py-1 px-2.5">
                  {f4A?.namaPengurusBarang || 'Hj. AMINAH, SE'}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Nama Pengguna/ Peminjam</td>
                <td className="border border-black py-1 px-2.5">
                  {f4A?.namaPenerima || f1?.identitas.nama || ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Kondisi Fasilitas</td>
                <td className="border border-black py-1 px-2.5">
                  {f4A ? f4A.kondisiFasilitas || f1?.barang.kondisi || 'Baik' : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Kelengkapan</td>
                <td className="border border-black py-1 px-2.5">{f4A?.kelengkapan || ''}</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Foto Kondisi Awal</td>
                <td className="border border-black py-1 px-2.5">Terlampir</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5 align-top">Keterangan</td>
                <td className="border border-black py-1 px-2.5 min-h-[28px]">
                  {f4A?.catatanKondisiAwal || ''}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <ul className="pl-9 list-disc text-[11.5px] space-y-0.5">
          <li>Fasilitas telah diterima dalam kondisi sebagaimana tercatat</li>
          <li>Pengguna/Peminjam bertanggung jawab atas penggunaan fasilitas selama berada dalam penguasaannya.</li>
        </ul>

        <div className="text-center pt-1">
          Banjarmasin,{' '}
          {f4A?.waktuSerahTerima ? formatTanggalIndonesia(f4A.waktuSerahTerima, false) : '.................... 2026'}
        </div>

        <div className="grid grid-cols-2 gap-6 text-center pt-1 print-break-inside-avoid">
          <div>
            <p>Yang menyerahkan,</p>
            <p>Pengurus Barang</p>
            <div className="h-16 flex items-center justify-center">
              {f4A?.tandaTanganPengurusBarang && (
                <img
                  src={f4A.tandaTanganPengurusBarang}
                  alt="TTD Pengurus Barang"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold underline underline-offset-2">Hj. AMINAH, SE</p>
            <p className="font-mono text-[11px]">NIP 197712102007012018</p>
          </div>
          <div>
            <p>Yang menerima,</p>
            <p>Pengguna/Peminjam</p>
            <div className="h-16 flex items-center justify-center">
              {f4A?.tandaTanganPemohon && (
                <img
                  src={f4A.tandaTanganPemohon}
                  alt="TTD Pemohon"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold">
              {f4A?.namaPenerima ? `(${f4A.namaPenerima})` : '(nama lengkap)'}
            </p>
          </div>
        </div>
      </div>

      <hr className="border-t-2 border-black my-3" />

      {/* B. PENGEMBALIAN FASILITAS */}
      <div className="space-y-2.5 print-break-inside-avoid">
        <p className="font-semibold">B. &nbsp; PENGEMBALIAN FASILITAS</p>
        <p className="pl-5 text-[11.5px]">Diisi setelah selesai penggunaan</p>

        <div className="pl-5">
          <table className="w-full border-collapse border border-black text-[12px]">
            <tbody>
              <tr>
                <td className="border border-black py-1 px-2.5 w-52">Nomor Permohonan</td>
                <td className="border border-black py-1 px-2.5 font-mono">
                  {!blank && request?.nomorPermohonan ? request.nomorPermohonan : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Tanggal/Jam Pengembalian</td>
                <td className="border border-black py-1 px-2.5">
                  {f4B?.waktuPengembalian ? formatTanggalIndonesia(f4B.waktuPengembalian) : ''}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Nama Pengguna/ Peminjam</td>
                <td className="border border-black py-1 px-2.5">
                  {f4B?.namaPengembali || (!blank && f4A ? f1?.identitas.nama : '')}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Nama Pengurus Barang</td>
                <td className="border border-black py-1 px-2.5">
                  {f4B?.namaPengurusBarang || 'Hj. AMINAH, SE'}
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Kondisi Akhir</td>
                <td className="border border-black py-1 px-2.5">{f4B?.kondisiAkhir || ''}</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Kelengkapan</td>
                <td className="border border-black py-1 px-2.5">{f4B?.kelengkapan || ''}</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Foto Kondisi Akhir</td>
                <td className="border border-black py-1 px-2.5">Terlampir</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">
                  Terdapat kerusakan/ kehilangan/ penyalahgunaan
                </td>
                <td className="border border-black py-1 px-2.5">
                  <span className="inline-flex items-center mr-6">
                    <CheckBoxGlyph checked={f4B?.adaInsiden === 'Ya'} /> Ya
                  </span>
                  <span className="inline-flex items-center">
                    <CheckBoxGlyph checked={f4B?.adaInsiden === 'Tidak'} /> Tidak
                  </span>
                </td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Uraian Kejadian</td>
                <td className="border border-black py-1 px-2.5">{f4B?.uraianKejadian || ''}</td>
              </tr>
              <tr>
                <td className="border border-black py-1 px-2.5">Tindakan Awal</td>
                <td className="border border-black py-1 px-2.5">{f4B?.tindakanAwal || ''}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="text-center pt-1">
          Banjarmasin,{' '}
          {f4B?.waktuPengembalian ? formatTanggalIndonesia(f4B.waktuPengembalian, false) : '.................... 2026'}
        </div>

        <div className="grid grid-cols-2 gap-6 text-center pt-1">
          <div>
            <p>Yang menyerahkan,</p>
            <p>Pengguna/Peminjam</p>
            <div className="h-16 flex items-center justify-center">
              {f4B?.tandaTanganPemohon && (
                <img
                  src={f4B.tandaTanganPemohon}
                  alt="TTD Pemohon"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold">
              {f4B?.namaPengembali ? `(${f4B.namaPengembali})` : '(nama lengkap)'}
            </p>
          </div>
          <div>
            <p>Yang menerima,</p>
            <p>Pengurus Barang</p>
            <div className="h-16 flex items-center justify-center">
              {f4B?.tandaTanganPengurusBarang && (
                <img
                  src={f4B.tandaTanganPengurusBarang}
                  alt="TTD Pengurus Barang"
                  referrerPolicy="no-referrer"
                  className="max-h-14 object-contain"
                />
              )}
            </div>
            <p className="font-semibold underline underline-offset-2">Hj. AMINAH, SE</p>
            <p className="font-mono text-[11px]">NIP 197712102007012018</p>
          </div>
        </div>
      </div>

      {/* Lampiran Foto when filled */}
      {!blank && (f4A?.fotoKondisiAwal || f4B?.fotoKondisiAkhir) && (
        <div className="print-page-break pt-4 border-t border-slate-300 space-y-4">
          <h3 className="text-sm font-bold uppercase text-center">
            Lampiran Dokumentasi Foto Kondisi Fasilitas ({request?.nomorPermohonan})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {f4A?.fotoKondisiAwal && (
              <div className="border border-black p-2 space-y-1">
                <p className="text-xs font-bold">Foto Kondisi Awal (Serah Terima)</p>
                <img
                  src={f4A.fotoKondisiAwal}
                  alt="Lampiran Foto Kondisi Awal"
                  referrerPolicy="no-referrer"
                  className="w-full h-52 object-cover"
                />
                <p className="text-[11px]">{f4A.catatanKondisiAwal}</p>
              </div>
            )}
            {f4B?.fotoKondisiAkhir && (
              <div className="border border-black p-2 space-y-1">
                <p className="text-xs font-bold">Foto Kondisi Akhir (Pengembalian)</p>
                <img
                  src={f4B.fotoKondisiAkhir}
                  alt="Lampiran Foto Kondisi Akhir"
                  referrerPolicy="no-referrer"
                  className="w-full h-52 object-cover"
                />
                <p className="text-[11px]">{f4B.catatanKondisiAkhir}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface BlankFormsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialForm?: 1 | 2 | 3 | 4;
}

export const BlankFormsModal: React.FC<BlankFormsModalProps> = ({ isOpen, onClose, initialForm = 1 }) => {
  const [selectedForm, setSelectedForm] = useState<1 | 2 | 3 | 4>(initialForm);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState('');

  if (!isOpen || typeof document === 'undefined') return null;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setNotice('');
    try {
      const fileName = await downloadFormPdf(selectedForm, { blank: true });
      setNotice(`Berhasil mengunduh ${fileName}`);
    } catch {
      setNotice('Gagal membuat berkas PDF. Silakan gunakan tombol Cetak Printer.');
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div className="print-modal-root fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="print-modal-panel bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[94vh] flex flex-col shadow-xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#0F294A]">
              Cetak &amp; Unduh Blangko Formulir Kosong (Belum Diisi)
            </h2>
            <p className="text-xs text-slate-600">
              Pilih formulir yang ingin diunduh sebagai PDF atau dicetak dalam format blangko kosong siap isi manual.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Menyiapkan PDF...' : `Unduh PDF Formulir ${selectedForm}`}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Printer</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau blangko"
              className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="no-print px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => {
                  setSelectedForm(num as 1 | 2 | 3 | 4);
                  setNotice('');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  selectedForm === num
                    ? 'bg-[#0F294A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Formulir {num}
                {num === 1 && ' (Permohonan)'}
                {num === 2 && ' (Verifikasi & Persetujuan)'}
                {num === 3 && ' (Surat Ijin)'}
                {num === 4 && ' (Serah Terima & Kembali)'}
              </button>
            ))}
          </div>
          {notice && <span className="text-xs font-medium text-emerald-700">{notice}</span>}
        </div>

        <div className="print-modal-scroll flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-100">
          <div className="print-modal-paper max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm p-6 sm:p-10">
            {selectedForm === 1 && <PrintableFormulir1 blank />}
            {selectedForm === 2 && <PrintableFormulir2 blank />}
            {selectedForm === 3 && <PrintableFormulir3 blank />}
            {selectedForm === 4 && <PrintableFormulir4 blank />}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

interface FormPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  formNumber: 1 | 2 | 3 | 4;
  request?: LoanRequest | null;
  initialVariant?: 'filled' | 'blank';
}

export const FormPrintPreviewModal: React.FC<FormPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  formNumber,
  request,
  initialVariant = 'filled',
}) => {
  const [variant, setVariant] = useState<'filled' | 'blank'>(initialVariant);
  const [downloading, setDownloading] = useState(false);
  const [notice, setNotice] = useState('');

  if (!isOpen || typeof document === 'undefined') return null;

  const isBlank = variant === 'blank';
  const formTitleMap: Record<1 | 2 | 3 | 4, string> = {
    1: 'Formulir 1 — Permohonan Peminjaman Fasilitas Kantor',
    2: 'Formulir 2 — Verifikasi dan Persetujuan',
    3: 'Formulir 3 — Surat Ijin Penggunaan / Peminjaman',
    4: 'Formulir 4 — Serah Terima & Pengembalian',
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setNotice('');
    try {
      const fileName = await downloadFormPdf(formNumber, { request, blank: isBlank });
      setNotice(`Berhasil mengunduh ${fileName}`);
    } catch {
      setNotice('Gagal membuat berkas PDF. Silakan gunakan tombol Cetak Printer.');
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div className="print-modal-root fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="print-modal-panel bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[94vh] flex flex-col shadow-xl">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#0F294A]">{formTitleMap[formNumber]}</h2>
            <p className="text-xs text-slate-600">
              {isBlank
                ? 'Pratinjau blangko kosong siap cetak untuk pengisian manual.'
                : `Pratinjau berkas terisi (${request?.nomorPermohonan || 'Draf'}) siap unduh PDF atau cetak.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Printer</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau cetak"
              className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="no-print px-5 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setVariant('filled');
                setNotice('');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                variant === 'filled' ? 'bg-[#0F294A] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Formulir Terisi
            </button>
            <button
              type="button"
              onClick={() => {
                setVariant('blank');
                setNotice('');
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                variant === 'blank' ? 'bg-[#0F294A] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Blangko Kosong
            </button>
          </div>
          {notice && <span className="text-xs font-medium text-emerald-700">{notice}</span>}
        </div>

        <div className="print-modal-scroll flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-100">
          <div className="print-modal-paper max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm p-6 sm:p-10">
            {formNumber === 1 && <PrintableFormulir1 request={request} blank={isBlank} />}
            {formNumber === 2 && <PrintableFormulir2 request={request} blank={isBlank} />}
            {formNumber === 3 && <PrintableFormulir3 request={request} blank={isBlank} />}
            {formNumber === 4 && <PrintableFormulir4 request={request} blank={isBlank} />}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
