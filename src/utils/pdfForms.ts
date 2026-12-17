import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  formatTanggalIndonesia,
  KETENTUAN_SURAT_IZIN_F3,
  PERNYATAAN_KOMITMEN_F1,
  UNSUR_PEMERIKSAAN_F2A,
} from '../constants/officialData';
import { PEMKOT_BANJARMASIN_LOGO } from '../components/OfficialCrest';
import type { LoanRequest } from '../types';

const DOTS = '..............................................................................';
const SHORT_DOTS = '..............................';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 16;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const BOTTOM_LIMIT = PAGE_H - 18;

async function normalizeImageToPngOrJpeg(
  src?: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!src || typeof src !== 'string') return null;
  if (src.startsWith('data:image/png;base64,')) {
    return { dataUrl: src, format: 'PNG' };
  }
  if (src.startsWith('data:image/jpeg;base64,') || src.startsWith('data:image/jpg;base64,')) {
    return { dataUrl: src, format: 'JPEG' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.naturalWidth || 240);
        canvas.height = Math.max(1, img.naturalHeight || 160);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderCrestPng(): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; width: number; height: number } | null> {
  try {
    const res = await fetch(PEMKOT_BANJARMASIN_LOGO);
    if (res.ok) {
      const blob = await res.blob();
      const dataUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      if (dataUrl) {
        const dims = await new Promise<{ width: number; height: number }>((resolve) => {
          const img = new Image();
          img.onload = () =>
            resolve({
              width: img.naturalWidth || 364,
              height: img.naturalHeight || 549,
            });
          img.onerror = () => resolve({ width: 364, height: 549 });
          img.src = dataUrl;
        });
        return { dataUrl, format: 'PNG', width: dims.width, height: dims.height };
      }
    }
  } catch {
    // fallback to Image-based canvas normalization below
  }
  const fallback = await normalizeImageToPngOrJpeg(PEMKOT_BANJARMASIN_LOGO);
  return fallback ? { ...fallback, width: 364, height: 549 } : null;
}

function drawCheckbox(doc: jsPDF, x: number, yTop: number, size: number, checked: boolean) {
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.3);
  doc.rect(x, yTop, size, size);
  if (checked) {
    doc.setLineWidth(0.45);
    doc.line(x + size * 0.18, yTop + size * 0.54, x + size * 0.42, yTop + size * 0.8);
    doc.line(x + size * 0.42, yTop + size * 0.8, x + size * 0.84, yTop + size * 0.22);
    doc.setLineWidth(0.3);
  }
}

function ensurePageSpace(doc: jsPDF, y: number, neededHeight: number): number {
  if (y + neededHeight > BOTTOM_LIMIT) {
    doc.addPage();
    return 18;
  }
  return y;
}

function writeKeyValueLines(
  doc: jsPDF,
  rows: Array<{ label: string; value: string }>,
  startY: number,
  labelWidth = 52,
  lineHeight = 4.6,
  indentX = MARGIN_X + 4
): number {
  let y = startY;
  const colonX = indentX + labelWidth;
  const valX = colonX + 3.5;
  const valMaxW = PAGE_W - MARGIN_X - valX;

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);

  for (const row of rows) {
    const wrapped = doc.splitTextToSize(row.value || '-', valMaxW) as string[];
    const needed = Math.max(1, wrapped.length) * lineHeight + 0.8;
    y = ensurePageSpace(doc, y, needed);

    doc.text(row.label, indentX, y);
    doc.text(':', colonX, y);
    doc.text(wrapped, valX, y);
    y += needed;
  }
  return y;
}

async function generateFormulir1Pdf(doc: jsPDF, request?: LoanRequest | null, blank = false) {
  const f1 = !blank ? request?.formulir1 : undefined;
  const ext = f1?.eksternal?.isExternal ? f1.eksternal : undefined;
  const nomor = !blank && request?.nomorPermohonan ? request.nomorPermohonan : SHORT_DOTS;
  const tgl = f1?.tanggalPengajuan
    ? formatTanggalIndonesia(f1.tanggalPengajuan, false)
    : '......................... 2026';

  const waktuLabel = f1
    ? `${formatTanggalIndonesia(f1.barang.waktuMulai)} s.d. ${formatTanggalIndonesia(f1.barang.waktuSelesai)}`
    : DOTS;

  let y = 18;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('FORMULIR PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR', PAGE_W / 2, y, { align: 'center' });
  y += 5.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Nomor : ${nomor}`, PAGE_W / 2, y, { align: 'center' });
  if (ext) {
    y += 4.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('PEMOHON LUAR INSTANSI / KOLABORASI PUBLIK', PAGE_W / 2, y, { align: 'center' });
    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
  }
  y += 8;

  const addressee = [
    'Kepada yth.',
    'Kepala Dinas Perpustakaan dan Kearsipan',
    'c.q. Kasubbag Umum Kepegawaian',
    'Dinas Perpustakaan dan Kearsipan',
    'di -',
  ];
  for (const line of addressee) {
    doc.text(line, MARGIN_X, y);
    y += 4.8;
  }
  doc.text('tempat', MARGIN_X + 10, y);
  y += 8;

  doc.text('Dengan hormat, saya yang bertanda tangan dibawah ini :', MARGIN_X, y);
  y += 5.5;

  y = writeKeyValueLines(doc, [
    { label: 'a. Nama', value: f1?.identitas.nama || DOTS },
    { label: ext ? 'b. NIK / No. Identitas' : 'b. NIP', value: f1?.identitas.nip || DOTS },
    { label: 'c. Jabatan', value: f1?.identitas.jabatan || DOTS },
    { label: ext ? 'd. Lembaga / Instansi' : 'd. Unit Kerja', value: f1?.identitas.unitKerja || DOTS },
    { label: 'e. Nomor WA', value: f1?.identitas.nomorWa || DOTS },
    {
      label: ext ? 'f. Pimpinan Lembaga' : 'f. Nama Atasan Langsung',
      value: f1?.identitas.namaAtasanLangsung || DOTS,
    },
  ], y);

  if (ext) {
    y += 3;
    y = ensurePageSpace(doc, y, 22);
    doc.setFont('times', 'bold');
    doc.text('Rincian Lembaga & Surat Permohonan (Luar Instansi):', MARGIN_X, y);
    doc.setFont('times', 'normal');
    y += 5;

    const extRows = [
      { label: 'Nama Lembaga', value: ext.namaLembaga },
      { label: 'Alamat / Kontak', value: ext.alamatLembaga },
      { label: 'Nomor Surat Resmi', value: ext.nomorSuratPermohonan || '-' },
      { label: 'Perihal Surat', value: ext.perihalSurat },
      { label: 'Jumlah Peserta', value: ext.jumlahPeserta || '-' },
      { label: 'Lampiran Berkas', value: ext.lampiranKeterangan || '-' },
    ];
    if (ext.rundownRingkas && ext.rundownRingkas !== '-') {
      extRows.push({ label: 'Ringkasan Rundown', value: ext.rundownRingkas });
    }
    y = writeKeyValueLines(doc, extRows, y);
  }

  y += 3.5;
  y = ensurePageSpace(doc, y, 20);
  doc.text(
    'Mengajukan permohonan penggunaan/ peminjaman fasilitas kantor dengan rincian sebagai berikut :',
    MARGIN_X,
    y
  );
  y += 5.5;

  y = writeKeyValueLines(doc, [
    { label: 'a. Nama dan Spesifikasi Barang', value: f1?.barang.namaSpesifikasiBarang || DOTS },
    { label: 'b. NIBAR Ebmd', value: f1?.barang.nibarEbmd || DOTS },
    { label: 'c. Jumlah unit', value: f1 ? `${f1.barang.jumlahUnit} unit` : DOTS },
    { label: 'd. Kondisi', value: f1?.barang.kondisi || DOTS },
    { label: 'e. Keperluan', value: f1?.barang.keperluan || DOTS },
    { label: 'f. Waktu/tanggal', value: waktuLabel },
    { label: 'g. Lokasi', value: f1?.barang.lokasiPenggunaan || DOTS },
    { label: 'h. Keterangan', value: f1 ? f1.barang.keterangan || '-' : DOTS },
  ], y);

  y += 3.5;
  y = ensurePageSpace(doc, y, 20);
  doc.text('Dengan menandatangani formulir ini, saya menyatakan berkomitmen penuh untuk :', MARGIN_X, y);
  y += 5.2;

  doc.setFontSize(10);
  for (let i = 0; i < PERNYATAAN_KOMITMEN_F1.length; i++) {
    const teks = PERNYATAAN_KOMITMEN_F1[i];
    const textX = f1 ? MARGIN_X + 10.5 : MARGIN_X + 6;
    const wrapped = doc.splitTextToSize(teks, PAGE_W - MARGIN_X - textX) as string[];
    const h = wrapped.length * 4.3 + 1.2;
    y = ensurePageSpace(doc, y, h);

    doc.text(`${i + 1}.`, MARGIN_X + 1, y);
    if (f1) {
      drawCheckbox(doc, MARGIN_X + 5.8, y - 3.1, 3.2, Boolean(f1.komitmenDicentang[i]));
    }
    doc.text(wrapped, textX, y);
    y += h;
  }

  y += 3;
  y = ensurePageSpace(doc, y, 42);
  doc.setFontSize(10.5);
  const closing = doc.splitTextToSize(
    'Demikian surat permohonan peminjaman ini disampaikan, atas pertimbangannya diucapkan terima kasih.',
    CONTENT_W
  ) as string[];
  doc.text(closing, MARGIN_X, y);
  y += closing.length * 4.8 + 5;

  const sigCenterX = PAGE_W - MARGIN_X - 34;
  doc.text(`Banjarmasin, ${tgl}`, sigCenterX, y, { align: 'center' });
  y += 4.8;
  doc.text(ext ? `Pemohon (${ext.namaLembaga})` : 'Pemohon', sigCenterX, y, { align: 'center' });
  y += 2;

  const sigImg = await normalizeImageToPngOrJpeg(f1?.tandaTanganPemohon);
  if (sigImg) {
    doc.addImage(sigImg.dataUrl, sigImg.format, sigCenterX - 22, y, 44, 18);
  }
  y += 21;

  doc.setFont('times', 'bold');
  doc.text(f1?.identitas.nama ? `(${f1.identitas.nama})` : '(nama lengkap)', sigCenterX, y, {
    align: 'center',
  });
  if (f1?.identitas.nip && f1.identitas.nip !== '-') {
    y += 4.4;
    doc.setFont('times', 'normal');
    doc.setFontSize(9.5);
    doc.text(`NIP ${f1.identitas.nip}`, sigCenterX, y, { align: 'center' });
  }
}

async function generateFormulir2Pdf(doc: jsPDF, request?: LoanRequest | null, blank = false) {
  const f2A = !blank ? request?.formulir2A : undefined;
  const f2B = !blank ? request?.formulir2B : undefined;

  let y = 17;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('FORMULIR VERIFIKASI DAN PERSETUJUAN', PAGE_W / 2, y, { align: 'center' });
  y += 5;
  doc.setFontSize(11);
  doc.text('PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR', PAGE_W / 2, y, { align: 'center' });
  if (!blank && request?.nomorPermohonan) {
    y += 4.8;
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(`Nomor Permohonan: ${request.nomorPermohonan}`, PAGE_W / 2, y, { align: 'center' });
  }
  y += 8;

  // Section A
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text('A.   Verifikasi', MARGIN_X, y);
  y += 5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text('Diisi oleh Pengurus Barang', MARGIN_X + 6, y);
  y += 4;

  const tableX = MARGIN_X + 6;
  const tableW = PAGE_W - MARGIN_X - tableX;
  const colHasilW = 42;
  const colUnsurW = tableW - colHasilW;
  const colHalfW = colHasilW / 2;

  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.3);
  doc.setFont('times', 'bold');
  doc.rect(tableX, y, colUnsurW, 7);
  doc.rect(tableX + colUnsurW, y, colHasilW, 7);
  doc.text('Unsur Verifikasi', tableX + colUnsurW / 2, y + 4.8, { align: 'center' });
  doc.text('Hasil', tableX + colUnsurW + colHasilW / 2, y + 4.8, { align: 'center' });
  y += 7;

  doc.setFont('times', 'normal');
  for (let i = 0; i < UNSUR_PEMERIKSAAN_F2A.length; i++) {
    const uraian = UNSUR_PEMERIKSAAN_F2A[i];
    const hasil = f2A?.pemeriksaan[i]?.hasil;
    const wrapped = doc.splitTextToSize(uraian, colUnsurW - 4) as string[];
    const rowH = Math.max(6.5, wrapped.length * 4.2 + 2.4);

    doc.rect(tableX, y, colUnsurW, rowH);
    doc.rect(tableX + colUnsurW, y, colHalfW, rowH);
    doc.rect(tableX + colUnsurW + colHalfW, y, colHalfW, rowH);

    doc.text(wrapped, tableX + 2, y + 4.4);

    drawCheckbox(doc, tableX + colUnsurW + 3.5, y + 1.8, 3.2, hasil === 'Ya');
    doc.text('Ya', tableX + colUnsurW + 8, y + 4.4);

    drawCheckbox(doc, tableX + colUnsurW + colHalfW + 2.5, y + 1.8, 3.2, hasil === 'Tidak');
    doc.text('Tidak', tableX + colUnsurW + colHalfW + 7, y + 4.4);

    y += rowH;
  }

  y += 5;
  const catatanText = f2A ? f2A.catatan || '-' : '....................................................................................';
  const catatanWrapped = doc.splitTextToSize(`Catatan: ${catatanText}`, tableW) as string[];
  doc.text(catatanWrapped, tableX, y);
  y += catatanWrapped.length * 4.4 + 2.5;

  doc.setFont('times', 'bold');
  doc.text('Status Verifikasi:', tableX, y);
  y += 5;
  doc.setFont('times', 'normal');

  const verifStatuses: Array<'Dapat diproses' | 'Dikembalikan untuk dilengkapi' | 'Tidak dapat diproses'> = [
    'Dapat diproses',
    'Dikembalikan untuk dilengkapi',
    'Tidak dapat diproses',
  ];
  for (const st of verifStatuses) {
    drawCheckbox(doc, tableX + 1, y - 3.1, 3.2, f2A?.statusVerifikasi === st);
    doc.text(st, tableX + 6, y);
    y += 5;
  }

  // Pengurus Barang Signature (Right)
  const sigX = PAGE_W - MARGIN_X - 60;
  y += 2;
  doc.text(
    `Banjarmasin, ${
      f2A?.waktuVerifikasi ? formatTanggalIndonesia(f2A.waktuVerifikasi, false) : '..............................'
    }`,
    sigX,
    y
  );
  y += 4.5;
  doc.text('Pengurus Barang', sigX, y);
  y += 1.5;

  const sig2AImg = await normalizeImageToPngOrJpeg(f2A?.tandaTanganPengurusBarang);
  if (sig2AImg) {
    doc.addImage(sig2AImg.dataUrl, sig2AImg.format, sigX, y, 38, 15);
  }
  y += 17;
  doc.setFont('times', 'bold');
  doc.text('Hj. AMINAH, SE', sigX, y);
  doc.line(sigX, y + 0.8, sigX + 34, y + 0.8);
  y += 4.2;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('NIP 197712102007012018', sigX, y);

  // Section B
  y += 9;
  y = ensurePageSpace(doc, y, 72);
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text('B.   Persetujuan', MARGIN_X, y);
  y += 5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text('Diisi oleh Pejabat yang Berwenang', MARGIN_X + 6, y);
  y += 5.5;

  const keputusanList: Array<'Disetujui' | 'Disetujui dengan Syarat' | 'Ditolak'> = [
    'Disetujui',
    'Disetujui dengan Syarat',
    'Ditolak',
  ];
  for (const kep of keputusanList) {
    drawCheckbox(doc, tableX + 1, y - 3.1, 3.2, f2B?.keputusan === kep);
    doc.text(kep, tableX + 6, y);
    y += 5;
  }

  y += 2;
  doc.text('Alasan Penolakan atau Catatan Persetujuan:', tableX, y);
  y += 4.8;
  const alasanText = f2B
    ? f2B.alasanAtauSyarat || '-'
    : '........................................................................................';
  const alasanWrapped = doc.splitTextToSize(alasanText, tableW) as string[];
  doc.text(alasanWrapped, tableX, y);
  y += alasanWrapped.length * 4.5 + 4;

  // Kasubbag Signature (Right)
  y = ensurePageSpace(doc, y, 36);
  doc.text(
    `Banjarmasin, ${
      f2B?.waktuPersetujuan ? formatTanggalIndonesia(f2B.waktuPersetujuan, false) : '..............................'
    }`,
    sigX,
    y
  );
  y += 4.5;
  doc.text('Kasubbag Umum dan Kepegawaian', sigX, y);
  y += 1.5;

  const sig2BImg = await normalizeImageToPngOrJpeg(f2B?.tandaTanganKasubbag);
  if (sig2BImg) {
    doc.addImage(sig2BImg.dataUrl, sig2BImg.format, sigX, y, 38, 15);
  }
  y += 17;
  doc.setFont('times', 'bold');
  doc.text('HJ. NINA DELWINA, S.I.KOM', sigX, y);
  doc.line(sigX, y + 0.8, sigX + 52, y + 0.8);
  y += 4.2;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('NIP 198212042009032008', sigX, y);
}

async function generateFormulir3Pdf(doc: jsPDF, request?: LoanRequest | null, blank = false) {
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

  let y = 14;
  // Kop Surat
  const crest = await renderCrestPng();
  if (crest) {
    const crestH = 20.5;
    const crestW = crestH * (crest.width / Math.max(1, crest.height));
    doc.addImage(crest.dataUrl, crest.format, MARGIN_X + 1.5, y + 0.5, crestW, crestH);
  }
  const kopCenterX = PAGE_W / 2 + 6;
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.text('PEMERINTAH KOTA BANJARMASIN', kopCenterX, y + 4, { align: 'center' });
  doc.setFontSize(13.5);
  doc.text('DINAS PERPUSTAKAAN DAN KEARSIPAN', kopCenterX, y + 9.2, { align: 'center' });
  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  doc.text('Jalan K.S. Tubun RT.05 RW.01 Banjarmasin Kode Pos 70241', kopCenterX, y + 13.4, { align: 'center' });
  doc.text('Telepon (0511) 3362523 Faks. (0511) 3362523', kopCenterX, y + 17, { align: 'center' });
  doc.text('Laman: dispersip.banjarmasinkota.go.id   Pos-el: arsipusdok@gmail.com', kopCenterX, y + 20.6, {
    align: 'center',
  });

  y += 23.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
  doc.setLineWidth(0.25);
  doc.line(MARGIN_X, y + 1, PAGE_W - MARGIN_X, y + 1);
  y += 7;

  // Title
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  const titleText = 'SURAT IJIN PENGGUNAAN/ PEMINJAMAN FASILITAS KANTOR';
  doc.text(titleText, PAGE_W / 2, y, { align: 'center' });
  const titleW = doc.getTextWidth(titleText);
  doc.line(PAGE_W / 2 - titleW / 2, y + 0.9, PAGE_W / 2 + titleW / 2, y + 0.9);
  y += 5;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`Nomor : ${nomorSurat}`, PAGE_W / 2, y, { align: 'center' });
  y += 7;

  const intro = doc.splitTextToSize(
    `Berdasarkan surat permohonan peminjaman Barang Milik Daerah dari saudara nomor ${nomorPermohonan} tanggal ${tanggalPermohonan}, dengan ini memberikan Surat Ijin Penggunaan/Peminjaman Fasilitas Kantor kepada :`,
    CONTENT_W
  ) as string[];
  doc.text(intro, MARGIN_X, y);
  y += intro.length * 4.4 + 2;

  y = writeKeyValueLines(
    doc,
    [
      { label: 'a. Nama', value: f1?.identitas.nama || DOTS },
      { label: f1?.eksternal?.isExternal ? 'b. NIK / No. Identitas' : 'b. NIP', value: f1?.identitas.nip || DOTS },
      { label: 'c. Jabatan', value: f1?.identitas.jabatan || DOTS },
      {
        label: f1?.eksternal?.isExternal ? 'd. Lembaga / Instansi' : 'd. Unit Kerja',
        value: f1?.eksternal?.isExternal
          ? `${f1.identitas.unitKerja} (Pemohon Luar Instansi)`
          : f1?.identitas.unitKerja
            ? `${f1.identitas.unitKerja} — Dinas Perpustakaan dan Kearsipan`
            : `${SHORT_DOTS} Dinas Perpustakaan dan Kearsipan`,
      },
    ],
    y,
    46,
    4.3
  );

  y += 2;
  doc.text('dengan rincian sebagai berikut :', MARGIN_X, y);
  y += 4.8;

  y = writeKeyValueLines(
    doc,
    [
      { label: 'a. Nama dan Spesifikasi Barang', value: f1?.barang.namaSpesifikasiBarang || DOTS },
      { label: 'b. NIBAR Ebmd', value: f1?.barang.nibarEbmd || DOTS },
      { label: 'c. Jumlah unit', value: f1 ? `${f1.barang.jumlahUnit} unit` : DOTS },
      { label: 'd. Kondisi', value: f1?.barang.kondisi || DOTS },
      { label: 'e. Keperluan', value: f1?.barang.keperluan || DOTS },
      { label: 'f. Waktu/tanggal', value: waktuLabel },
      { label: 'g. Lokasi', value: f1?.barang.lokasiPenggunaan || DOTS },
      {
        label: 'h. Keterangan',
        value: f3?.syaratKhusus ? f3.syaratKhusus : f1 ? f1.barang.keterangan || '-' : DOTS,
      },
    ],
    y,
    50,
    4.3
  );

  y += 2.5;
  y = ensurePageSpace(doc, y, 25);
  doc.text(
    'Dengan ini memberikan ijin penggunaan/peminjaman fasilitas kantor tersebut diatas dengan ketentuan sebagai berikut :',
    MARGIN_X,
    y
  );
  y += 4.8;

  const clauses = [
    KETENTUAN_SURAT_IZIN_F3[0],
    KETENTUAN_SURAT_IZIN_F3[1],
    `Pihak pengguna/peminjam bertanggungjawab penuh atas keamanan, perawatan, dan pengembalian fasilitas kantor tersebut dalam kondisi baik seperti semula, dan barang akan dikembalikan pada tanggal ${tanggalKembali};`,
    KETENTUAN_SURAT_IZIN_F3[3],
    KETENTUAN_SURAT_IZIN_F3[4],
  ];

  doc.setFontSize(9.5);
  for (let i = 0; i < clauses.length; i++) {
    const wrapped = doc.splitTextToSize(clauses[i], CONTENT_W - 6) as string[];
    const h = wrapped.length * 4 + 0.9;
    y = ensurePageSpace(doc, y, h);
    doc.text(`${i + 1}.`, MARGIN_X + 1, y);
    doc.text(wrapped, MARGIN_X + 6, y);
    y += h;
  }

  y += 2;
  y = ensurePageSpace(doc, y, 48);
  doc.setFontSize(10);
  const closing = doc.splitTextToSize(
    'Demikian surat ini disampaikan dan digunakan dengan baik sesuai dengan ketentuan yang berlaku, terima kasih.',
    CONTENT_W
  ) as string[];
  doc.text(closing, MARGIN_X, y);
  y += closing.length * 4.4 + 5;

  // Bottom Grid: Left Paraf Table & Right Kepala Dinas
  const bottomStartY = y;
  const parafX = MARGIN_X;
  const parafW1 = 34;
  const parafW2 = 26;
  const parafHeaderH = 6;
  const parafRowH = 9;

  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.3);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.rect(parafX, bottomStartY + 10, parafW1 + parafW2, parafHeaderH);
  doc.text('Paraf', parafX + (parafW1 + parafW2) / 2, bottomStartY + 14.2, { align: 'center' });

  const parafRows = [
    { label: 'Sekretaris', dataUrl: f3?.parafSekretaris?.parafDataUrl },
    { label: 'Kasubbag Umpeg', dataUrl: f3?.parafKasubbagUmpeg?.parafDataUrl },
    { label: 'Pengurus Barang', dataUrl: f3?.parafPengurusBarang?.parafDataUrl },
  ];

  doc.setFont('times', 'normal');
  let py = bottomStartY + 10 + parafHeaderH;
  for (const pr of parafRows) {
    doc.rect(parafX, py, parafW1, parafRowH);
    doc.rect(parafX + parafW1, py, parafW2, parafRowH);
    doc.text(pr.label, parafX + 2, py + 5.8);
    const pImg = await normalizeImageToPngOrJpeg(pr.dataUrl);
    if (pImg) {
      doc.addImage(pImg.dataUrl, pImg.format, parafX + parafW1 + 3, py + 1, parafW2 - 6, parafRowH - 2);
    }
    py += parafRowH;
  }

  // Right: Kepala Dinas + TTE
  const kadisX = PAGE_W - MARGIN_X - 72;
  let ky = bottomStartY;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`Banjarmasin, ${tanggalPenetapan}`, kadisX, ky);
  ky += 4.5;
  doc.text('Kepala Dinas Perpustakaan dan Kearsipan', kadisX, ky);
  ky += 2.5;

  if (tte) {
    if (tte.metode === 'TTE') {
      const qrDataUrl = await QRCode.toDataURL(tte.qrPayload, {
        width: 180,
        margin: 1,
        color: { dark: '#0F294A', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      }).catch(() => '');

      doc.setDrawColor(120, 130, 145);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(kadisX, ky, 72, 20, 1.5, 1.5, 'FD');

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', kadisX + 1.5, ky + 1.5, 17, 17);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('Ditandatangani Elektronik (TTE)', kadisX + 20.5, ky + 5.2);
      doc.setFont('courier', 'normal');
      doc.setFontSize(6.8);
      doc.text(tte.kodeVerifikasi, kadisX + 20.5, ky + 9.4);
      doc.text(`SHA-256: ${tte.hashSha256.slice(0, 22)}...`, kadisX + 20.5, ky + 13.6);
      ky += 22.5;
    } else if (tte.tandaTanganManualUrl) {
      const mImg = await normalizeImageToPngOrJpeg(tte.tandaTanganManualUrl);
      if (mImg) {
        doc.addImage(mImg.dataUrl, mImg.format, kadisX + 4, ky, 40, 17);
      }
      ky += 21;
    } else {
      ky += 21;
    }
  } else {
    ky += 21;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text('WINDIASTI KARTIKA, ST.,MT', kadisX, ky);
  doc.line(kadisX, ky + 0.8, kadisX + 55, ky + 0.8);
  ky += 4.2;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('NIP 196906081997032006', kadisX, ky);
}

function drawTwoColTable(
  doc: jsPDF,
  x: number,
  startY: number,
  col1W: number,
  col2W: number,
  rows: Array<{ label: string; value: string; insidenChoice?: 'Ya' | 'Tidak' | '' }>
): number {
  let y = startY;
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.3);
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);

  for (const row of rows) {
    const labelWrapped = doc.splitTextToSize(row.label, col1W - 4) as string[];
    const valWrapped = row.insidenChoice !== undefined
      ? ['']
      : (doc.splitTextToSize(row.value || ' ', col2W - 4) as string[]);
    const lines = Math.max(labelWrapped.length, valWrapped.length, 1);
    const rowH = Math.max(5.8, lines * 4.1 + 1.8);

    y = ensurePageSpace(doc, y, rowH);
    doc.rect(x, y, col1W, rowH);
    doc.rect(x + col1W, y, col2W, rowH);
    doc.text(labelWrapped, x + 2, y + 4.1);

    if (row.insidenChoice !== undefined) {
      drawCheckbox(doc, x + col1W + 3, y + 1.4, 3.1, row.insidenChoice === 'Ya');
      doc.text('Ya', x + col1W + 7.5, y + 4.1);
      drawCheckbox(doc, x + col1W + 24, y + 1.4, 3.1, row.insidenChoice === 'Tidak');
      doc.text('Tidak', x + col1W + 28.5, y + 4.1);
    } else if (row.value) {
      doc.text(valWrapped, x + col1W + 2, y + 4.1);
    }
    y += rowH;
  }
  return y;
}

async function generateFormulir4Pdf(doc: jsPDF, request?: LoanRequest | null, blank = false) {
  const f1 = !blank ? request?.formulir1 : undefined;
  const f4A = !blank ? request?.formulir4A : undefined;
  const f4B = !blank ? request?.formulir4B : undefined;

  let y = 16;
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.text('FORMULIR SERAH TERIMA DAN PENGEMBALIAN', PAGE_W / 2, y, { align: 'center' });
  y += 4.8;
  doc.setFontSize(10.8);
  doc.text('PEMINJAMAN / PENGGUNAAN FASILITAS KANTOR', PAGE_W / 2, y, { align: 'center' });
  y += 7.5;

  // A. SERAH TERIMA FASILITAS
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text('A.   SERAH TERIMA FASILITAS', MARGIN_X, y);
  y += 4.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('Diisi pada saat fasilitas diserahkan', MARGIN_X + 6, y);
  y += 3.5;

  const tableX = MARGIN_X + 6;
  const tableW = PAGE_W - MARGIN_X - tableX;
  const col1W = 54;
  const col2W = tableW - col1W;

  y = drawTwoColTable(doc, tableX, y, col1W, col2W, [
    { label: 'Nomor Permohonan', value: !blank && request?.nomorPermohonan ? request.nomorPermohonan : '' },
    {
      label: 'Tanggal/Jam Serah Terima',
      value: f4A?.waktuSerahTerima ? formatTanggalIndonesia(f4A.waktuSerahTerima) : '',
    },
    { label: 'Nama Pengurus Barang', value: f4A?.namaPengurusBarang || 'Hj. AMINAH, SE' },
    { label: 'Nama Pengguna/ Peminjam', value: f4A?.namaPenerima || f1?.identitas.nama || '' },
    {
      label: 'Kondisi Fasilitas',
      value: f4A ? f4A.kondisiFasilitas || f1?.barang.kondisi || 'Baik' : '',
    },
    { label: 'Kelengkapan', value: f4A?.kelengkapan || '' },
    { label: 'Foto Kondisi Awal', value: 'Terlampir' },
    { label: 'Keterangan', value: f4A?.catatanKondisiAwal || '' },
  ]);

  y += 4.5;
  doc.setFontSize(9.2);
  doc.text('•  Fasilitas telah diterima dalam kondisi sebagaimana tercatat', MARGIN_X + 7, y);
  y += 4.2;
  doc.text(
    '•  Pengguna/Peminjam bertanggung jawab atas penggunaan fasilitas selama berada dalam penguasaannya.',
    MARGIN_X + 7,
    y
  );
  y += 5.5;

  doc.setFontSize(9.5);
  doc.text(
    `Banjarmasin, ${f4A?.waktuSerahTerima ? formatTanggalIndonesia(f4A.waktuSerahTerima, false) : '.................... 2026'}`,
    PAGE_W / 2,
    y,
    { align: 'center' }
  );
  y += 4.5;

  const leftColX = MARGIN_X + 34;
  const rightColX = PAGE_W - MARGIN_X - 34;
  doc.text('Yang menyerahkan,', leftColX, y, { align: 'center' });
  doc.text('Yang menerima,', rightColX, y, { align: 'center' });
  y += 4.2;
  doc.text('Pengurus Barang', leftColX, y, { align: 'center' });
  doc.text('Pengguna/Peminjam', rightColX, y, { align: 'center' });
  y += 1.5;

  const sig4APB = await normalizeImageToPngOrJpeg(f4A?.tandaTanganPengurusBarang);
  const sig4APem = await normalizeImageToPngOrJpeg(f4A?.tandaTanganPemohon);
  if (sig4APB) doc.addImage(sig4APB.dataUrl, sig4APB.format, leftColX - 18, y, 36, 13);
  if (sig4APem) doc.addImage(sig4APem.dataUrl, sig4APem.format, rightColX - 18, y, 36, 13);
  y += 15.5;

  doc.setFont('times', 'bold');
  doc.text('Hj. AMINAH, SE', leftColX, y, { align: 'center' });
  doc.line(leftColX - 15, y + 0.7, leftColX + 15, y + 0.7);
  doc.text(f4A?.namaPenerima ? `(${f4A.namaPenerima})` : '(nama lengkap)', rightColX, y, {
    align: 'center',
  });
  y += 4;
  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  doc.text('NIP 197712102007012018', leftColX, y, { align: 'center' });

  y += 4.5;
  doc.setLineWidth(0.55);
  doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y);
  doc.setLineWidth(0.3);
  y += 6.5;

  // B. PENGEMBALIAN FASILITAS
  y = ensurePageSpace(doc, y, 100);
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text('B.   PENGEMBALIAN FASILITAS', MARGIN_X, y);
  y += 4.5;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.text('Diisi setelah selesai penggunaan', MARGIN_X + 6, y);
  y += 3.5;

  y = drawTwoColTable(doc, tableX, y, col1W, col2W, [
    { label: 'Nomor Permohonan', value: !blank && request?.nomorPermohonan ? request.nomorPermohonan : '' },
    {
      label: 'Tanggal/Jam Pengembalian',
      value: f4B?.waktuPengembalian ? formatTanggalIndonesia(f4B.waktuPengembalian) : '',
    },
    {
      label: 'Nama Pengguna/ Peminjam',
      value: f4B?.namaPengembali || (!blank && f4A ? f1?.identitas.nama || '' : ''),
    },
    { label: 'Nama Pengurus Barang', value: f4B?.namaPengurusBarang || 'Hj. AMINAH, SE' },
    { label: 'Kondisi Akhir', value: f4B?.kondisiAkhir || '' },
    { label: 'Kelengkapan', value: f4B?.kelengkapan || '' },
    { label: 'Foto Kondisi Akhir', value: 'Terlampir' },
    {
      label: 'Terdapat kerusakan/ kehilangan/ penyalahgunaan',
      value: '',
      insidenChoice: f4B?.adaInsiden || '',
    },
    { label: 'Uraian Kejadian', value: f4B?.uraianKejadian || '' },
    { label: 'Tindakan Awal', value: f4B?.tindakanAwal || '' },
  ]);

  y += 5;
  y = ensurePageSpace(doc, y, 36);
  doc.setFontSize(9.5);
  doc.text(
    `Banjarmasin, ${
      f4B?.waktuPengembalian ? formatTanggalIndonesia(f4B.waktuPengembalian, false) : '.................... 2026'
    }`,
    PAGE_W / 2,
    y,
    { align: 'center' }
  );
  y += 4.5;

  doc.text('Yang menyerahkan,', leftColX, y, { align: 'center' });
  doc.text('Yang menerima,', rightColX, y, { align: 'center' });
  y += 4.2;
  doc.text('Pengguna/Peminjam', leftColX, y, { align: 'center' });
  doc.text('Pengurus Barang', rightColX, y, { align: 'center' });
  y += 1.5;

  const sig4BPem = await normalizeImageToPngOrJpeg(f4B?.tandaTanganPemohon);
  const sig4BPB = await normalizeImageToPngOrJpeg(f4B?.tandaTanganPengurusBarang);
  if (sig4BPem) doc.addImage(sig4BPem.dataUrl, sig4BPem.format, leftColX - 18, y, 36, 13);
  if (sig4BPB) doc.addImage(sig4BPB.dataUrl, sig4BPB.format, rightColX - 18, y, 36, 13);
  y += 15.5;

  doc.setFont('times', 'bold');
  doc.text(f4B?.namaPengembali ? `(${f4B.namaPengembali})` : '(nama lengkap)', leftColX, y, {
    align: 'center',
  });
  doc.text('Hj. AMINAH, SE', rightColX, y, { align: 'center' });
  doc.line(rightColX - 15, y + 0.7, rightColX + 15, y + 0.7);
  y += 4;
  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  doc.text('NIP 197712102007012018', rightColX, y, { align: 'center' });

  // Lampiran Foto Page
  if (!blank && (f4A?.fotoKondisiAwal || f4B?.fotoKondisiAkhir)) {
    doc.addPage();
    let py = 18;
    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.text(
      `LAMPIRAN DOKUMENTASI FOTO KONDISI FASILITAS (${request?.nomorPermohonan || ''})`,
      PAGE_W / 2,
      py,
      { align: 'center' }
    );
    py += 10;

    const imgW = (CONTENT_W - 8) / 2;
    const imgH = 62;

    if (f4A?.fotoKondisiAwal) {
      const boxX = MARGIN_X;
      doc.rect(boxX, py, imgW, imgH + 22);
      doc.setFont('times', 'bold');
      doc.setFontSize(9.5);
      doc.text('Foto Kondisi Awal (Serah Terima)', boxX + 3, py + 5.5);
      const photo1 = await normalizeImageToPngOrJpeg(f4A.fotoKondisiAwal);
      if (photo1) {
        doc.addImage(photo1.dataUrl, photo1.format, boxX + 3, py + 8, imgW - 6, imgH);
      }
      doc.setFont('times', 'normal');
      doc.setFontSize(8.5);
      const cap1 = doc.splitTextToSize(f4A.catatanKondisiAwal || '-', imgW - 6) as string[];
      doc.text(cap1.slice(0, 2), boxX + 3, py + imgH + 13);
    }

    if (f4B?.fotoKondisiAkhir) {
      const boxX = MARGIN_X + imgW + 8;
      doc.rect(boxX, py, imgW, imgH + 22);
      doc.setFont('times', 'bold');
      doc.setFontSize(9.5);
      doc.text('Foto Kondisi Akhir (Pengembalian)', boxX + 3, py + 5.5);
      const photo2 = await normalizeImageToPngOrJpeg(f4B.fotoKondisiAkhir);
      if (photo2) {
        doc.addImage(photo2.dataUrl, photo2.format, boxX + 3, py + 8, imgW - 6, imgH);
      }
      doc.setFont('times', 'normal');
      doc.setFontSize(8.5);
      const cap2 = doc.splitTextToSize(f4B.catatanKondisiAkhir || '-', imgW - 6) as string[];
      doc.text(cap2.slice(0, 2), boxX + 3, py + imgH + 13);
    }
  }
}

export async function downloadFormPdf(
  formNumber: 1 | 2 | 3 | 4,
  options: { request?: LoanRequest | null; blank?: boolean } = {}
): Promise<string> {
  const { request = null, blank = false } = options;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  if (formNumber === 1) {
    await generateFormulir1Pdf(doc, request, blank);
  } else if (formNumber === 2) {
    await generateFormulir2Pdf(doc, request, blank);
  } else if (formNumber === 3) {
    await generateFormulir3Pdf(doc, request, blank);
  } else {
    await generateFormulir4Pdf(doc, request, blank);
  }

  const cleanNomor =
    !blank && request?.nomorPermohonan && request.nomorPermohonan !== '(Belum Diterbitkan)'
      ? request.nomorPermohonan.replace(/[^a-zA-Z0-9_-]+/g, '-')
      : 'Blangko-Kosong';
  const fileName = `SIPAS_Formulir-${formNumber}_${cleanNomor}.pdf`;

  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

  return fileName;
}
