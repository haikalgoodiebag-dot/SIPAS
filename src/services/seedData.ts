import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { UNSUR_PEMERIKSAAN_F2A } from '../constants/officialData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AssetItem, AuthUser, Formulir3Data, LoanRequest, UserRole } from '../types';
import { buildPublicSummaryPayload, computeCanonicalTteHash } from '../utils/slaAndTte';

function createCanvasStrokePng(seed: string): string {
  const w = 220;
  const h = 72;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const phase = (hash % 100) / 25;
  ctx.strokeStyle = '#0F294A';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let t = 0; t <= 80; t++) {
    const u = t / 80;
    const x = 22 + u * 172 + Math.sin(u * 14 + phase) * 8;
    const y = 38 + Math.sin(u * 9 + phase) * 14 + Math.cos(u * 21) * 6;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  return canvas.toDataURL('image/png');
}

function createSampleAssetPhotoPng(label: string, accent: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, 320, 180);
  ctx.strokeStyle = '#0F294A';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 312, 172);
  ctx.fillStyle = accent;
  ctx.fillRect(48, 36, 224, 92);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 160, 88);
  ctx.fillStyle = '#334155';
  ctx.font = '11px sans-serif';
  ctx.fillText('Dokumentasi Kondisi Aset BMD', 160, 152);
  return canvas.toDataURL('image/png');
}

export const OFFICIAL_ASSETS_SEED: Omit<AssetItem, 'id'>[] = [
  {
    nama: 'Kendaraan Dinas Operasional Roda 4 (Toyota Innova)',
    spesifikasi: 'MPV Operasional DA 1042 PN, BBM sesuai ketentuan tugas luar',
    nibar: '1.3.2.02.01.02.001.001',
    jumlahTotal: 1,
    kondisiDefault: 'Baik',
    kategori: 'Kendaraan dinas',
    lokasiPenyimpanan: 'Garasi Halaman Depo Arsip',
    tersedia: true,
    aksesPeminjaman: 'internal',
  },
  {
    nama: 'Laptop Operasional Lapangan',
    spesifikasi: 'Core i5 Gen-12, RAM 16GB, SSD 512GB, Tas Laptop & Charger',
    nibar: '1.3.2.10.01.02.001.007',
    jumlahTotal: 4,
    kondisiDefault: 'Baik',
    kategori: 'Perangkat komputer/laptop',
    lokasiPenyimpanan: 'Ruang Subbagian Umum & Kepegawaian',
    tersedia: true,
    aksesPeminjaman: 'internal',
  },
  {
    nama: 'Printer Laserjet & Scanner Dokumen Portable',
    spesifikasi: 'Printer duplex A4/F4 + kabel daya, kabel USB, dan toner cadangan',
    nibar: '1.3.2.10.02.03.004.005',
    jumlahTotal: 2,
    kondisiDefault: 'Baik',
    kategori: 'Printer/perangkat pendukung',
    lokasiPenyimpanan: 'Ruang Pengelolaan Arsip',
    tersedia: true,
    aksesPeminjaman: 'internal',
  },
  {
    nama: 'Proyektor LCD Epson EB-X500 & Layar Tripod',
    spesifikasi: '3600 Lumens XGA HDMI + Layar Screen 70x70 inch',
    nibar: '1.3.2.05.02.06.002.004',
    jumlahTotal: 3,
    kondisiDefault: 'Baik',
    kategori: 'Proyektor',
    lokasiPenyimpanan: 'Gudang Perlengkapan Umpeg',
    tersedia: true,
    aksesPeminjaman: 'keduanya',
  },
  {
    nama: 'Aula / Ruang Rapat Utama Depo Arsip Lantai 2',
    spesifikasi: 'Kapasitas 80 kursi, AC sentral, meja pimpinan, proyektor terpasang',
    nibar: '1.3.3.01.01.01.001.001',
    jumlahTotal: 1,
    kondisiDefault: 'Baik',
    kategori: 'Ruang rapat',
    lokasiPenyimpanan: 'Gedung Depo Arsip Jl. K.S. Tubun Lt. 2',
    tersedia: true,
    aksesPeminjaman: 'keduanya',
  },
  {
    nama: 'Rumah Dinas / Mess Tamu Dinas Perpustakaan & Kearsipan',
    spesifikasi: 'Unit hunian dinas beserta kelengkapan kunci dan perlengkapan dasar',
    nibar: '1.3.3.01.02.01.002.001',
    jumlahTotal: 1,
    kondisiDefault: 'Baik',
    kategori: 'Rumah dinas',
    lokasiPenyimpanan: 'Komplek Rumah Dinas Pemko Banjarmasin',
    tersedia: true,
    aksesPeminjaman: 'internal',
  },
  {
    nama: 'Perangkat Komunikasi Lapangan (HT / Modem & Router Kegiatan)',
    spesifikasi: '4 unit Handy Talkie UHF + charger dock & 1 unit modem WiFi portable',
    nibar: '1.3.2.06.02.01.003.002',
    jumlahTotal: 2,
    kondisiDefault: 'Baik',
    kategori: 'Peralatan komunikasi',
    lokasiPenyimpanan: 'Gudang Perlengkapan Umpeg',
    tersedia: true,
    aksesPeminjaman: 'internal',
  },
  {
    nama: 'Kamera Mirrorless Dokumentasi & Lensa Kit',
    spesifikasi: 'Kamera 24MP 4K, Lensa 16-50mm, SD Card 64GB, 2 Baterai, Tas',
    nibar: '1.3.2.06.01.02.004.003',
    jumlahTotal: 2,
    kondisiDefault: 'Baik',
    kategori: 'Peralatan dokumentasi',
    lokasiPenyimpanan: 'Lemari Arsip Perlengkapan',
    tersedia: true,
    aksesPeminjaman: 'keduanya',
  },
  {
    nama: 'Mobil Perpustakaan Keliling & Sistem Tata Suara Operasional',
    spesifikasi: 'Armada box literasi lengkap rak buku, speaker aktif 15 inch & 2 mic wireless',
    nibar: '1.3.2.02.01.04.003.001',
    jumlahTotal: 2,
    kondisiDefault: 'Baik',
    kategori: 'Peralatan operasional',
    lokasiPenyimpanan: 'Pool Armada DISPERSIP',
    tersedia: true,
    aksesPeminjaman: 'keduanya',
  },
  {
    nama: 'Fasilitas Lainnya (Tenda Kerucut 3x3m, Meja Lipat & Papan Display)',
    spesifikasi: 'Tenda terop pameran + 5 standing frame display + 2 meja lipat HPL',
    nibar: '1.3.2.05.01.05.008.002',
    jumlahTotal: 4,
    kondisiDefault: 'Baik',
    kategori: 'Fasilitas lainnya',
    lokasiPenyimpanan: 'Gudang Halaman Belakang',
    tersedia: true,
    aksesPeminjaman: 'keduanya',
  },
];

export const DEFAULT_SAMPLE_ASSETS: AssetItem[] = OFFICIAL_ASSETS_SEED.map((asset, index) => ({
  ...asset,
  id: `ast_${String(index + 1).padStart(2, '0')}`,
}));

export async function seedSampleAssetsOnly(existingAssets: AssetItem[] = []): Promise<number> {
  const existingIds = new Set(existingAssets.map((a) => a.id));
  const candidates = DEFAULT_SAMPLE_ASSETS.filter((a) => !existingIds.has(a.id));
  if (candidates.length === 0) return 0;

  try {
    const checks = await Promise.all(candidates.map((asset) => getDoc(doc(db, 'assets', asset.id))));
    const missing = candidates.filter((_, idx) => !checks[idx]?.exists());
    if (missing.length === 0) return 0;

    const batch = writeBatch(db);
    for (const asset of missing) {
      const { id: assetId, ...assetPayload } = asset;
      batch.set(doc(db, 'assets', assetId), {
        ...assetPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'assets');
  }
}

function getWorkingTimeOffsetIso(workingHoursAgo: number): string {
  const d = new Date();
  let remainingMinutes = Math.round(workingHoursAgo * 60);
  let guard = 0;
  while (remainingMinutes > 0 && guard < 20000) {
    guard++;
    d.setTime(d.getTime() - 15 * 60 * 1000);
    const day = d.getDay();
    const hr = d.getHours();
    if (day !== 0 && day !== 6 && hr >= 8 && hr < 16) {
      remainingMinutes -= 15;
    }
  }
  return d.toISOString();
}

export async function seedInitialSipasData(adminUser: AuthUser): Promise<void> {
  const now = Date.now();
  const futureStart = (hoursAhead: number) => new Date(now + hoursAhead * 3600000).toISOString();
  const pastHours = (hoursAgo: number) => new Date(now - hoursAgo * 3600000).toISOString();

  const sigPemohon1 = createCanvasStrokePng('pemohon1');
  const sigPemohon2 = createCanvasStrokePng('pemohon2');
  const sigPemohon3 = createCanvasStrokePng('pemohon3');
  const sigPemohon4 = createCanvasStrokePng('pemohon4');
  const sigPB = createCanvasStrokePng('hj_aminah');
  const sigKasubbag = createCanvasStrokePng('hj_nina');
  const parafPB = createCanvasStrokePng('paraf_aminah');
  const parafKasubbag = createCanvasStrokePng('paraf_nina');
  const parafSekretaris = createCanvasStrokePng('paraf_norhayati');
  const photoInitial = createSampleAssetPhotoPng('Kondisi Awal Baik', '#1E3A8A');

  const checklistAllYes = UNSUR_PEMERIKSAAN_F2A.map((uraian, idx) => ({
    nomor: idx + 1,
    uraian,
    hasil: (idx === 4 || idx === 5 ? 'Tidak' : 'Ya') as 'Ya' | 'Tidak',
  }));

  const req1Created = getWorkingTimeOffsetIso(4.5);
  const req1F3: Formulir3Data = {
    nomorSuratIzin: '001/PINJAM/XII/2026',
    syaratKhusus: 'Pastikan tata suara aula dinonaktifkan dan ruangan dikunci kembali setelah kegiatan selesai.',
    parafPengurusBarang: {
      parafDataUrl: parafPB,
      nama: 'Hj. AMINAH, SE',
      nip: '197712102007012018',
      jabatan: 'Pengurus Barang',
      waktu: getWorkingTimeOffsetIso(3.5),
    },
    parafKasubbagUmpeg: {
      parafDataUrl: parafKasubbag,
      nama: 'HJ. NINA DELWINA, S.I.KOM',
      nip: '198212042009032008',
      jabatan: 'Kasubbag Umum dan Kepegawaian',
      waktu: getWorkingTimeOffsetIso(2.5),
    },
    parafSekretaris: {
      parafDataUrl: parafSekretaris,
      nama: 'Dra. Hj. Norhayati, M.AP',
      nip: '197506142000032005',
      jabatan: 'Sekretaris Dinas',
      waktu: getWorkingTimeOffsetIso(1.5),
    },
    tanggalTerbit: getWorkingTimeOffsetIso(1),
  };

  const req1: LoanRequest = {
    id: 'req_001',
    nomorPermohonan: '001/PINJAM/XII/2026',
    ownerUserId: adminUser.id,
    ownerBidang: 'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
    status: 'Surat Izin Terbit (Siap Serah Terima)',
    createdAt: req1Created,
    updatedAt: getWorkingTimeOffsetIso(1),
    formulir1: {
      identitas: {
        nama: 'Rahmadani, S.Sos',
        nip: '198611082011012009',
        jabatan: 'Pustakawan Ahli Muda',
        unitKerja: 'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
        nomorWa: '081251009988',
        namaAtasanLangsung: 'Kepala Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
      },
      barang: {
        assetId: 'ast_05',
        namaSpesifikasiBarang: 'Aula / Ruang Rapat Utama Depo Arsip Lantai 2',
        nibarEbmd: '1.3.3.01.01.01.001.001',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Rapat Koordinasi Gerakan Pembudayaan Kegemaran Membaca Kota Banjarmasin',
        waktuMulai: futureStart(18),
        waktuSelesai: futureStart(26),
        lokasiPenggunaan: 'Gedung Depo Arsip Jl. K.S. Tubun Lt. 2',
        keterangan: 'Memerlukan penataan kursi model U-shape.',
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: sigPemohon1,
      tanggalPengajuan: req1Created,
    },
    formulir2A: {
      pemeriksaan: checklistAllYes,
      catatan: 'Aula tersedia sesuai jadwal dan kelengkapan teknis siap pakai.',
      statusVerifikasi: 'Dapat diproses',
      tandaTanganPengurusBarang: sigPB,
      namaPemeriksa: 'Hj. AMINAH, SE',
      nipPemeriksa: '197712102007012018',
      waktuVerifikasi: getWorkingTimeOffsetIso(3.5),
    },
    formulir2B: {
      keputusan: 'Disetujui dengan Syarat',
      alasanAtauSyarat: 'Pastikan tata suara aula dinonaktifkan dan ruangan dikunci kembali setelah kegiatan selesai.',
      tandaTanganKasubbag: sigKasubbag,
      namaPejabat: 'HJ. NINA DELWINA, S.I.KOM',
      nipPejabat: '198212042009032008',
      waktuPersetujuan: getWorkingTimeOffsetIso(2.5),
    },
    formulir3: req1F3,
    activityLog: [],
  };

  const tteCode1 = 'TTE-DISPERSIP-2026-001A';
  const tteTime1 = getWorkingTimeOffsetIso(1);
  req1F3.pengesahanKepalaDinas = {
    metode: 'TTE',
    kodeVerifikasi: tteCode1,
    hashSha256: await computeCanonicalTteHash(req1, req1F3, tteCode1, tteTime1),
    qrPayload: `SIPAS-TTE|${tteCode1}|001/PINJAM/XII/2026`,
    waktuPengesahan: tteTime1,
    namaKepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
    catatanKeaslian:
      'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin dan sah tanpa tanda tangan basah.',
  };

  const req2Created = getWorkingTimeOffsetIso(20);
  const req2Handover = getWorkingTimeOffsetIso(14);
  const req2F3: Formulir3Data = {
    nomorSuratIzin: '002/PINJAM/XII/2026',
    syaratKhusus: 'Kembalikan baterai dan SD card dalam kondisi utuh setelah liputan selesai.',
    parafPengurusBarang: {
      parafDataUrl: parafPB,
      nama: 'Hj. AMINAH, SE',
      nip: '197712102007012018',
      jabatan: 'Pengurus Barang',
      waktu: getWorkingTimeOffsetIso(18),
    },
    parafKasubbagUmpeg: {
      parafDataUrl: parafKasubbag,
      nama: 'HJ. NINA DELWINA, S.I.KOM',
      nip: '198212042009032008',
      jabatan: 'Kasubbag Umum dan Kepegawaian',
      waktu: getWorkingTimeOffsetIso(16),
    },
    parafSekretaris: {
      parafDataUrl: parafSekretaris,
      nama: 'Dra. Hj. Norhayati, M.AP',
      nip: '197506142000032005',
      jabatan: 'Sekretaris Dinas',
      waktu: getWorkingTimeOffsetIso(15),
    },
    tanggalTerbit: getWorkingTimeOffsetIso(14.5),
  };
  const req2: LoanRequest = {
    id: 'req_002',
    nomorPermohonan: '002/PINJAM/XII/2026',
    ownerUserId: adminUser.id,
    ownerBidang: 'Bidang Pengelolaan Arsip',
    status: 'Sedang Dipinjam',
    createdAt: req2Created,
    updatedAt: req2Handover,
    handoverAt: req2Handover,
    formulir1: {
      identitas: {
        nama: 'Muhammad Rizky, A.Md',
        nip: '198904122015031002',
        jabatan: 'Pengelola Bahan Pustaka',
        unitKerja: 'Bidang Pengelolaan Arsip',
        nomorWa: '081348001122',
        namaAtasanLangsung: 'Kepala Bidang Pengelolaan Arsip',
      },
      barang: {
        assetId: 'ast_08',
        namaSpesifikasiBarang: 'Kamera Mirrorless Dokumentasi & Lensa Kit',
        nibarEbmd: '1.3.2.06.01.02.004.003',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Dokumentasi Sosialisasi Layanan Silang Layan Perpustakaan Kecamatan',
        waktuMulai: pastHours(28),
        waktuSelesai: pastHours(5),
        lokasiPenggunaan: 'Kecamatan Banjarmasin Selatan',
        keterangan: 'Perlu tas pelindung hujan.',
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: sigPemohon2,
      tanggalPengajuan: req2Created,
    },
    formulir2A: {
      pemeriksaan: checklistAllYes,
      catatan: 'Unit kamera dan lensa kit lengkap 2 baterai.',
      statusVerifikasi: 'Dapat diproses',
      tandaTanganPengurusBarang: sigPB,
      namaPemeriksa: 'Hj. AMINAH, SE',
      nipPemeriksa: '197712102007012018',
      waktuVerifikasi: getWorkingTimeOffsetIso(18),
    },
    formulir2B: {
      keputusan: 'Disetujui',
      alasanAtauSyarat: 'Kembalikan baterai dan SD card dalam kondisi utuh setelah liputan selesai.',
      tandaTanganKasubbag: sigKasubbag,
      namaPejabat: 'HJ. NINA DELWINA, S.I.KOM',
      nipPejabat: '198212042009032008',
      waktuPersetujuan: getWorkingTimeOffsetIso(16),
    },
    formulir3: req2F3,
    formulir4A: {
      fotoKondisiAwal: photoInitial,
      kondisiFasilitas: 'Baik',
      kelengkapan: 'Kamera, Lensa Kit 16-50mm, 2 Baterai, SD Card 64GB, Tas',
      catatanKondisiAwal: 'Bodi kamera mulus, lensa bersih, 2 baterai terisi penuh.',
      tandaTanganPengurusBarang: sigPB,
      tandaTanganPemohon: sigPemohon2,
      namaPengurusBarang: 'Hj. AMINAH, SE',
      nipPengurusBarang: '197712102007012018',
      namaPenerima: 'Muhammad Rizky, A.Md',
      waktuSerahTerima: req2Handover,
    },
    activityLog: [],
  };
  const tteCode2 = 'TTE-DISPERSIP-2026-002B';
  const tteTime2 = getWorkingTimeOffsetIso(14.5);
  req2F3.pengesahanKepalaDinas = {
    metode: 'TTE',
    kodeVerifikasi: tteCode2,
    hashSha256: await computeCanonicalTteHash(req2, req2F3, tteCode2, tteTime2),
    qrPayload: `SIPAS-TTE|${tteCode2}|002/PINJAM/XII/2026`,
    waktuPengesahan: tteTime2,
    namaKepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
    catatanKeaslian:
      'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin.',
  };

  const req3Created = getWorkingTimeOffsetIso(11.5);
  const req3: LoanRequest = {
    id: 'req_003',
    nomorPermohonan: '003/PINJAM/XII/2026',
    ownerUserId: adminUser.id,
    ownerBidang: 'Bidang Pembinaan dan Pengawasan Kearsipan',
    status: 'Diajukan',
    createdAt: req3Created,
    updatedAt: req3Created,
    formulir1: {
      identitas: {
        nama: 'Siti Fatimah, S.AP',
        nip: '198307222009031004',
        jabatan: 'Arsiparis Ahli Pertama',
        unitKerja: 'Bidang Pembinaan dan Pengawasan Kearsipan',
        nomorWa: '085249003344',
        namaAtasanLangsung: 'Kepala Bidang Pembinaan dan Pengawasan Kearsipan',
      },
      barang: {
        assetId: 'ast_03',
        namaSpesifikasiBarang: 'Printer Laserjet & Scanner Dokumen Portable',
        nibarEbmd: '1.3.2.10.02.03.004.005',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Alih Media dan Digitalisasi Arsip Statis Perangkat Daerah',
        waktuMulai: futureStart(20),
        waktuSelesai: futureStart(44),
        lokasiPenggunaan: 'Kantor Kecamatan Banjarmasin Tengah',
        keterangan: 'Digunakan untuk pemindaian arsip tahun 1998-2005.',
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: sigPemohon3,
      tanggalPengajuan: req3Created,
    },
    activityLog: [],
  };

  const req4Created = getWorkingTimeOffsetIso(6);
  const req4: LoanRequest = {
    id: 'req_004',
    nomorPermohonan: '004/PINJAM/XII/2026',
    ownerUserId: adminUser.id,
    ownerBidang: 'Sekretariat',
    status: 'Disetujui (Proses Paraf & Pengesahan Surat Izin)',
    createdAt: req4Created,
    updatedAt: getWorkingTimeOffsetIso(2),
    formulir1: {
      identitas: {
        nama: 'Noor Hidayah, SE',
        nip: '198405192010012007',
        jabatan: 'Analis Perencanaan Evaluasi dan Pelaporan',
        unitKerja: 'Sekretariat',
        nomorWa: '08115007766',
        namaAtasanLangsung: 'Sekretaris Dinas',
      },
      barang: {
        assetId: 'ast_01',
        namaSpesifikasiBarang: 'Kendaraan Dinas Operasional Roda 4 (Toyota Innova)',
        nibarEbmd: '1.3.2.02.01.02.001.001',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Konsultasi Penyusunan Laporan Kinerja Instansi ke Pemerintah Provinsi Kalsel',
        waktuMulai: futureStart(30),
        waktuSelesai: futureStart(38),
        lokasiPenggunaan: 'Kantor Gubernur Kalimantan Selatan, Banjarbaru',
        keterangan: 'Perjalanan dinas dalam daerah provinsi.',
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: sigPemohon4,
      tanggalPengajuan: req4Created,
    },
    formulir2A: {
      pemeriksaan: checklistAllYes,
      catatan: 'Kendaraan dinas siap pakai, jadwal tidak bentrok.',
      statusVerifikasi: 'Dapat diproses',
      tandaTanganPengurusBarang: sigPB,
      namaPemeriksa: 'Hj. AMINAH, SE',
      nipPemeriksa: '197712102007012018',
      waktuVerifikasi: getWorkingTimeOffsetIso(4),
    },
    formulir2B: {
      keputusan: 'Disetujui',
      alasanAtauSyarat: 'Catat kilometer awal dan akhir pada buku kendali kendaraan.',
      tandaTanganKasubbag: sigKasubbag,
      namaPejabat: 'HJ. NINA DELWINA, S.I.KOM',
      nipPejabat: '198212042009032008',
      waktuPersetujuan: getWorkingTimeOffsetIso(3),
    },
    formulir3: {
      nomorSuratIzin: '004/PINJAM/XII/2026',
      syaratKhusus: 'Catat kilometer awal dan akhir pada buku kendali kendaraan.',
      parafPengurusBarang: {
        parafDataUrl: parafPB,
        nama: 'Hj. AMINAH, SE',
        nip: '197712102007012018',
        jabatan: 'Pengurus Barang',
        waktu: getWorkingTimeOffsetIso(2.5),
      },
      parafKasubbagUmpeg: {
        parafDataUrl: parafKasubbag,
        nama: 'HJ. NINA DELWINA, S.I.KOM',
        nip: '198212042009032008',
        jabatan: 'Kasubbag Umum dan Kepegawaian',
        waktu: getWorkingTimeOffsetIso(2),
      },
      tanggalTerbit: '',
    },
    activityLog: [],
  };

  try {
    const batch = writeBatch(db);

    OFFICIAL_ASSETS_SEED.forEach((asset, index) => {
      const assetId = `ast_${String(index + 1).padStart(2, '0')}`;
      batch.set(doc(db, 'assets', assetId), {
        ...asset,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const sampleReqs = [req1, req2, req3, req4];
    for (const r of sampleReqs) {
      const reqPayload: Record<string, unknown> = {
        nomorPermohonan: r.nomorPermohonan,
        ownerUid: adminUser.id,
        ownerBidang: r.ownerBidang,
        status: r.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        formulir1: r.formulir1,
      };
      if (r.handoverAt) reqPayload.handoverAt = r.handoverAt;
      if (r.formulir2A) reqPayload.formulir2A = r.formulir2A;
      if (r.formulir2B) reqPayload.formulir2B = r.formulir2B;
      if (r.formulir3) reqPayload.formulir3 = r.formulir3;
      if (r.formulir4A) reqPayload.formulir4A = r.formulir4A;

      batch.set(doc(db, 'requests', r.id), reqPayload);

      const logRef = doc(collection(db, 'requests', r.id, 'activityLogs'), `log_${r.id}_01`);
      const existingLog = await getDoc(logRef);
      if (!existingLog.exists()) {
        batch.set(logRef, {
          actorUid: adminUser.id,
          actorName: r.formulir1.identitas.nama,
          actorRoleLabel: 'Pemohon Bidang',
          action: 'Pengajuan Formulir 1',
          detail: `Permohonan ${r.nomorPermohonan} (${r.formulir1.barang.namaSpesifikasiBarang}) dicatat pada sistem.`,
          immutable: true,
          timestamp: serverTimestamp(),
        });
      }

      const tte = r.formulir3?.pengesahanKepalaDinas;
      if (tte) {
        const tteRegRef = doc(db, 'tte_registry', tte.kodeVerifikasi);
        const tteHashRef = doc(db, 'tte_hashes', tte.hashSha256);
        const [existingReg, existingHash] = await Promise.all([getDoc(tteRegRef), getDoc(tteHashRef)]);
        if (!existingReg.exists()) {
          batch.set(tteRegRef, {
            nomorPermohonan: r.nomorPermohonan,
            nomorSuratIzin: r.formulir3!.nomorSuratIzin,
            kodeVerifikasi: tte.kodeVerifikasi,
            hashSha256: tte.hashSha256,
            metode: tte.metode || 'TTE',
            namaKepalaDinas: tte.namaKepalaDinas,
            nipKepalaDinas: tte.nipKepalaDinas,
            waktuPengesahan: tte.waktuPengesahan,
            unitPemohon: r.formulir1.identitas.unitKerja,
            namaBarang: r.formulir1.barang.namaSpesifikasiBarang,
            nibarEbmd: r.formulir1.barang.nibarEbmd,
            jumlahUnit: r.formulir1.barang.jumlahUnit,
            waktuMulai: r.formulir1.barang.waktuMulai,
            waktuSelesai: r.formulir1.barang.waktuSelesai,
            lokasiPenggunaan: r.formulir1.barang.lokasiPenggunaan,
            catatanKeaslian: tte.catatanKeaslian,
            createdAt: serverTimestamp(),
          });
        }
        if (!existingHash.exists()) {
          batch.set(tteHashRef, {
            kodeVerifikasi: tte.kodeVerifikasi,
            createdAt: serverTimestamp(),
          });
        }
      }
    }

    const notifSeeds: Array<{
      id: string;
      role: UserRole;
      bidang: string;
      req: LoanRequest;
      title: string;
      message: string;
      severity: 'info' | 'warning' | 'critical';
    }> = [
      {
        id: 'notif_seed_01',
        role: 'pengurus_barang',
        bidang: 'Subbagian Umum dan Kepegawaian',
        req: req3,
        title: 'Permohonan Baru Menunggu Verifikasi (SLA)',
        message: `${req3.nomorPermohonan} dari ${req3.ownerBidang} menunggu verifikasi Formulir 2A.`,
        severity: 'warning',
      },
      {
        id: 'notif_seed_02',
        role: 'pengurus_barang',
        bidang: 'Subbagian Umum dan Kepegawaian',
        req: req2,
        title: 'Peringatan Keterlambatan Pengembalian',
        message: `${req2.nomorPermohonan} (${req2.formulir1.barang.namaSpesifikasiBarang}) telah melewati jadwal pengembalian.`,
        severity: 'critical',
      },
      {
        id: 'notif_seed_03',
        role: 'sekretaris',
        bidang: 'Sekretariat',
        req: req4,
        title: 'Menunggu Paraf Tahap 3 Formulir 3',
        message: `Surat Izin ${req4.nomorPermohonan} siap dibubuhi paraf Sekretaris Dinas.`,
        severity: 'info',
      },
    ];

    for (const n of notifSeeds) {
      batch.set(doc(db, 'notifications', n.id), {
        recipientKey: n.role === 'pemohon' ? `bidang:${n.bidang}` : `role:${n.role}`,
        targetUserId: '',
        targetRole: n.role,
        targetBidang: n.bidang,
        requestId: n.req.id,
        nomorPermohonan: n.req.nomorPermohonan,
        title: n.title,
        message: n.message,
        severity: n.severity,
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    const summaryPayload = buildPublicSummaryPayload(sampleReqs);
    batch.set(doc(db, 'public_summary', 'portal'), {
      ...summaryPayload,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialSipasData');
  }
}
