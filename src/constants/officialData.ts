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
      'Mengisi identitas lengkap, memilih atau mengetik aset BMD dengan deteksi bentrok jadwal otomatis, mencentang 6 komitmen, dan menandatangani di layar.',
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
  pengurus_barang: 'Pengurus Barang',
  kasubbag_umpeg: 'Kasubbag Umum & Kepegawaian',
  sekretaris: 'Sekretaris Dinas',
  kepala_dinas: 'Kepala Dinas',
};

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
