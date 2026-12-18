export const JENIS_FASILITAS_LIST: string[] = [
  'Kendaraan dinas',
  'Perangkat komputer/laptop',
  'Printer/perangkat pendukung',
  'Proyektor',
  'Ruang rapat',
  'Rumah dinas',
  'Peralatan komunikasi',
  'Peralatan dokumentasi',
  'Peralatan operasional',
  'Fasilitas lainnya',
];

export const PERNYATAAN_KOMITMEN_F1: string[] = [
  'Menggunakan fasilitas kantor yang saya mohonkan hanya digunakan untuk kepentingan kedinasan sesuai tujuan di atas',
  'Tidak menggunakan fasilitas kantor tersebut untuk kepentingan pribadi, keluarga, kelompok, usaha pribadi atau pihak lain yang tidak berhubungan dengan pelaksanaan tugas kedinasan;',
  'Menjaga keamanan dan kondisi fasilitas selama berada dalam penguasaan saya',
  'Melaporkan setiap kerusakan, kehilangan atau kejadian lainnya yang mempengaruhi kondisi fasilitas',
  'Mengembalikan fasilitas sesuai waktu yang telah disetujui',
  'Bertanggung jawab dan bersedia menerima sanksi disiplin apabila terdapat penyalahgunaan atau penggunaan yang tidak sesuai dengan permohonan, serta melakukan penggantian/perbaikan dengan biaya sendiri jika terjadi kerusakan/kehilangan akibat kelalaian saya',
];

export const UNSUR_PEMERIKSAAN_F2A: string[] = [
  'Permohonan lengkap',
  'Fasilitas tersedia',
  'Tidak terdapat jadwal penggunaan yang bertabrakan',
  'Tujuan penggunaan sesuai tugas kedinasan',
  'Penggunaan di luar jam kerja',
  'Penggunaan di luar kantor',
  'Memerlukan persetujuan pejabat berwenang',
];

export const KETENTUAN_SURAT_IZIN_F3: string[] = [
  'Fasilitas Kantor hanya digunakan untuk kepentingan kedinasan.',
  'Dilarang menggunakan fasilitas kantor tersebut untuk kepentingan pribadi, keluarga, kelompok, usaha pribadi atau pihak lain yang tidak berhubungan dengan pelaksanaan tugas kedinasan;',
  'Pihak pengguna/peminjam bertanggungjawab penuh atas keamanan, perawatan, dan pengembalian fasilitas kantor tersebut dalam kondisi baik seperti semula, dan barang akan dikembalikan sesuai jadwal yang disetujui;',
  'Pihak pengguna/peminjam wajib melaporkan setiap kerusakan, kehilangan atau kejadian lainnya yang mempengaruhi kondisi fasilitas;',
  'Pihak pengguna/peminjam bersedia bertanggung jawab dan menerima sanksi disiplin apabila terdapat penyalahgunaan atau penggunaan yang tidak sesuai dengan permohonan, serta melakukan penggantian/perbaikan dengan biaya sendiri jika terjadi kerusakan/kehilangan akibat kelalaian saya',
];

export const ALUR_RESMI_TAHAPAN = [
  {
    nomor: '01',
    formulir: 'Formulir 1',
    judul: 'Permohonan Peminjaman',
    pelaku: 'Pemohon Per Bidang',
    ringkasan:
      'Mengisi identitas lengkap, memilih atau mengetik aset BMD dengan deteksi bentrok jadwal otomatis, dan menandatangani di layar.',
  },
  {
    nomor: '02',
    formulir: 'Formulir 2 (A & B)',
    judul: 'Verifikasi & Persetujuan',
    pelaku: 'Pengurus Barang & Kasubbag Umpeg',
    ringkasan:
      'Pengurus Barang memeriksa 7 unsur verifikasi (Bagian A), dilanjutkan persetujuan resmi atau catatan syarat oleh Kasubbag Umum dan Kepegawaian (Bagian B).',
  },
  {
    nomor: '03',
    formulir: 'Formulir 3',
    judul: 'Paraf & Surat Ijin TTE',
    pelaku: 'Pengurus Barang, Kasubbag, Sekretaris & Kepala Dinas',
    ringkasan:
      'Pembubuhan paraf berjenjang 3 pejabat dan pengesahan akhir Kepala Dinas menggunakan Tanda Tangan Elektronik (SHA-256 & QR Code) atau tanda tangan layar.',
  },
  {
    nomor: '04',
    formulir: 'Formulir 4 (A & B)',
    judul: 'Serah Terima & Pengembalian',
    pelaku: 'Pengurus Barang & Pemohon',
    ringkasan:
      'Penyerahan aset beserta foto kondisi awal dan tanda tangan kedua pihak setelah Surat Izin terbit, serta penerimaan kembali dengan pencatatan insiden.',
  },
];

export const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator Sistem',
  pemohon: 'Pemohon Bidang',
  pemohon_eksternal: 'Pemohon Luar Instansi',
  pengurus_barang: 'Pengurus Barang',
  kasubbag_umpeg: 'Kasubbag Umum & Kepegawaian',
  sekretaris: 'Sekretaris Dinas',
  kepala_dinas: 'Kepala Dinas',
};

export const EXTERNAL_FACILITY_PRESETS: Array<{
  id: string;
  nama: string;
  lokasi: string;
  nibar: string;
  keterangan: string;
}> = [
  {
    id: 'ext_kamboja',
    nama: 'Ruang / Area Layanan Perpustakaan Taman Kamboja Banjarmasin',
    lokasi: 'Perpustakaan Taman Kamboja, Jl. H. Anang Adenansi Banjarmasin',
    nibar: '-',
    keterangan: 'Pemakaian tempat kegiatan literasi / kolaborasi eksternal',
  },
  {
    id: 'ext_aula_depo',
    nama: 'Aula / Ruang Rapat Utama Depo Arsip Lantai 2',
    lokasi: 'Gedung Depo Arsip DISPERSIP, Jl. K.S. Tubun Lt. 2 Banjarmasin',
    nibar: '1.3.3.01.01.01.001.001',
    keterangan: 'Kapasitas 80 kursi, proyektor & tata suara',
  },
  {
    id: 'ext_pusling',
    nama: 'Mobil Perpustakaan Keliling & Sistem Tata Suara Operasional',
    lokasi: 'Lokasi Kegiatan Komunitas / Sekolah di Kota Banjarmasin',
    nibar: '1.3.2.02.01.04.003.001',
    keterangan: 'Dukungan armada buku bacaan & tata suara kegiatan literasi',
  },
];

export const BIDANG_OPTIONS: string[] = [
  'Bidang Pengelolaan Arsip',
  'Bidang Pembinaan dan Pengawasan Kearsipan',
  'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
  'Sekretariat',
];

export const LEGACY_BIDANG_MAP: Record<string, string> = {
  'Bidang Layanan & Pelestarian Bahan Pustaka': 'Bidang Pengelolaan Arsip',
  'Bidang Layanan dan Pelestarian Bahan Pustaka': 'Bidang Pengelolaan Arsip',
  'Bidang Pengelolaan & Pelestarian Arsip': 'Bidang Pembinaan dan Pengawasan Kearsipan',
  'Bidang Pengelolaan dan Pelestarian Arsip': 'Bidang Pembinaan dan Pengawasan Kearsipan',
  'Bidang Pengembangan Perpustakaan & Pembudayaan Kegemaran Membaca':
    'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
  'Bidang Pengembangan Perpustakaan dan Pembudayaan Kegemaran Membaca':
    'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
  'Bidang Pengembangan Perpustakaan dan Pembudayan Kegemaran Membaca':
    'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
};

export const LEGACY_JABATAN_MAP: Record<string, string> = {
  'Admin Bidang Layanan & Pelestarian Bahan Pustaka': 'Admin Bidang Pengelolaan Arsip',
  'Admin Bidang Pengelolaan & Pelestarian Arsip': 'Admin Bidang Pembinaan dan Pengawasan Kearsipan',
  'Admin Bidang Pengembangan Perpustakaan & PKM': 'Admin Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
};

export function normalizeLegacyBidang(value: string): string {
  const trimmed = value.trim();
  return LEGACY_BIDANG_MAP[trimmed] || trimmed;
}

export function normalizeLegacyJabatan(value: string): string {
  const trimmed = value.trim();
  return LEGACY_JABATAN_MAP[trimmed] || trimmed;
}

export const BOOTSTRAP_ADMIN_EMAIL = 'haikalgoodiebag@gmail.com';
export const INSTITUTIONAL_EMAIL_DOMAIN = 'sipas.dispersip.id';

export function buildInstitutionalEmail(username: string): string {
  return `${username.toLowerCase()}@${INSTITUTIONAL_EMAIL_DOMAIN}`;
}

export const OFFICIAL_ROLE_DIRECTORY = [
  {
    id: 'u_admin',
    username: 'admin.sipas',
    email: BOOTSTRAP_ADMIN_EMAIL,
    nama: 'Administrator Sistem SIPAS',
    nip: '198501012010011001',
    jabatan: 'Administrator Aplikasi BMD',
    bidang: 'Subbagian Umum dan Kepegawaian',
    role: 'admin' as const,
    roleLabel: 'Administrator Sistem',
    active: true,
    authMode: 'google' as const,
  },
  {
    id: 'u_pb',
    username: 'pengurus.barang',
    email: buildInstitutionalEmail('pengurus.barang'),
    nama: 'Hj. AMINAH, SE',
    nip: '197712102007012018',
    jabatan: 'Pengurus Barang Pengguna',
    bidang: 'Subbagian Umum dan Kepegawaian',
    role: 'pengurus_barang' as const,
    roleLabel: 'Pengurus Barang',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Barang#2026',
  },
  {
    id: 'u_kasubbag',
    username: 'kasubbag.umpeg',
    email: buildInstitutionalEmail('kasubbag.umpeg'),
    nama: 'HJ. NINA DELWINA, S.I.KOM',
    nip: '198212042009032008',
    jabatan: 'Kepala Subbagian Umum dan Kepegawaian',
    bidang: 'Subbagian Umum dan Kepegawaian',
    role: 'kasubbag_umpeg' as const,
    roleLabel: 'Kasubbag Umum & Kepegawaian',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Umpeg#2026',
  },
  {
    id: 'u_sekretaris',
    username: 'sekretaris.dinas',
    email: buildInstitutionalEmail('sekretaris.dinas'),
    nama: 'Dra. Hj. Norhayati, M.AP',
    nip: '197506142000032005',
    jabatan: 'Sekretaris Dinas',
    bidang: 'Sekretariat',
    role: 'sekretaris' as const,
    roleLabel: 'Sekretaris Dinas',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Sekretaris#2026',
  },
  {
    id: 'u_kadis',
    username: 'kepala.dinas',
    email: buildInstitutionalEmail('kepala.dinas'),
    nama: 'WINDIASTI KARTIKA, ST.,MT',
    nip: '196906081997032006',
    jabatan: 'Kepala Dinas Perpustakaan dan Kearsipan',
    bidang: 'Pimpinan Dinas',
    role: 'kepala_dinas' as const,
    roleLabel: 'Kepala Dinas',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Kadis#2026',
  },
  {
    id: 'u_bidang_layanan',
    username: 'bidang.layanan',
    email: buildInstitutionalEmail('bidang.layanan'),
    nama: 'Bidang Pengelolaan Arsip',
    nip: '198103152008012011',
    jabatan: 'Admin Bidang Pengelolaan Arsip',
    bidang: 'Bidang Pengelolaan Arsip',
    role: 'pemohon' as const,
    roleLabel: 'Pemohon Bidang',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Dispersip#2026',
  },
  {
    id: 'u_bidang_arsip',
    username: 'bidang.arsip',
    email: buildInstitutionalEmail('bidang.arsip'),
    nama: 'Bidang Pembinaan dan Pengawasan Kearsipan',
    nip: '198307222009031004',
    jabatan: 'Admin Bidang Pembinaan dan Pengawasan Kearsipan',
    bidang: 'Bidang Pembinaan dan Pengawasan Kearsipan',
    role: 'pemohon' as const,
    roleLabel: 'Pemohon Bidang',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Dispersip#2026',
  },
  {
    id: 'u_bidang_pengembangan',
    username: 'bidang.pengembangan',
    email: buildInstitutionalEmail('bidang.pengembangan'),
    nama: 'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
    nip: '198611082011012009',
    jabatan: 'Admin Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
    bidang: 'Bidang Pengembangan dan Pembudayaan Kegemaran Membaca',
    role: 'pemohon' as const,
    roleLabel: 'Pemohon Bidang',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Dispersip#2026',
  },
  {
    id: 'u_bidang_sekretariat',
    username: 'bidang.sekretariat',
    email: buildInstitutionalEmail('bidang.sekretariat'),
    nama: 'Sekretariat Dinas',
    nip: '198405192010012007',
    jabatan: 'Admin Sekretariat',
    bidang: 'Sekretariat',
    role: 'pemohon' as const,
    roleLabel: 'Pemohon Bidang',
    active: true,
    authMode: 'password' as const,
    demoPasswordHint: 'Dispersip#2026',
  },
];

export function formatTanggalIndonesia(isoString?: string, withTime = true): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const options: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  };
  if (withTime) {
    options.hour = '2-digit';
    options.minute = '2-digit';
  }
  return new Intl.DateTimeFormat('id-ID', options).format(date) + (withTime ? ' WITA' : '');
}

export function formatTanggalSingkat(isoString?: string): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Makassar',
  }).format(date);
}

export const ASSET_BORROW_SCOPE_LABELS: Record<'internal' | 'eksternal' | 'keduanya', string> = {
  internal: 'Internal Instansi',
  eksternal: 'Luar Instansi',
  keduanya: 'Internal & Luar Instansi',
};

export function normalizeAssetBorrowScope(raw: unknown): 'internal' | 'eksternal' | 'keduanya' {
  if (typeof raw !== 'string') return 'keduanya';
  const val = raw.trim().toLowerCase();
  if (!val) return 'keduanya';
  if (
    val === 'keduanya' ||
    val === 'semua' ||
    val === 'all' ||
    val === 'both' ||
    (val.includes('internal') && (val.includes('luar') || val.includes('eksternal') || val.includes('umum')))
  ) {
    return 'keduanya';
  }
  if (
    val === 'eksternal' ||
    val === 'external' ||
    val.includes('luar') ||
    val.includes('eksternal') ||
    val === 'umum' ||
    val === 'publik' ||
    val === 'masyarakat'
  ) {
    return 'eksternal';
  }
  if (
    val === 'internal' ||
    val.includes('internal') ||
    val.includes('dalam') ||
    val.includes('pegawai') ||
    val.includes('dinas')
  ) {
    return 'internal';
  }
  return 'keduanya';
}

export function isAssetAllowedForApplicant(
  scopeRaw: unknown,
  isExternalApplicant: boolean
): boolean {
  const scope = normalizeAssetBorrowScope(scopeRaw);
  if (scope === 'keduanya') return true;
  return isExternalApplicant ? scope === 'eksternal' : scope === 'internal';
}
