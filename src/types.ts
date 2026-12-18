export type UserRole =
  | 'admin'
  | 'pemohon'
  | 'pemohon_eksternal'
  | 'pengurus_barang'
  | 'kasubbag_umpeg'
  | 'sekretaris'
  | 'kepala_dinas';

export interface PublicUserOption {
  id: string;
  username: string;
  email?: string;
  nama: string;
  nip: string;
  jabatan: string;
  bidang: string;
  role: UserRole;
  roleLabel: string;
  active: boolean;
  authMode?: 'password' | 'google';
  demoPasswordHint?: string;
}

export interface AuthUser extends PublicUserOption {
  token?: string;
  trueRole?: UserRole;
}

export type AssetBorrowScope = 'internal' | 'eksternal' | 'keduanya';

export interface AssetItem {
  id: string;
  nama: string;
  spesifikasi: string;
  nibar: string;
  jumlahTotal: number;
  kondisiDefault: 'Baik' | 'Kurang Baik';
  kategori: string;
  lokasiPenyimpanan: string;
  tersedia: boolean;
  aksesPeminjaman?: AssetBorrowScope;
  customFields?: Record<string, string>;
}

export interface AssetExcelColumnMapping {
  nama: string;
  spesifikasi: string;
  nibar: string;
  jumlahTotal: string;
  kondisiDefault: string;
  kategori: string;
  lokasiPenyimpanan: string;
  aksesPeminjaman: string;
  tersedia: string;
}

export interface AssetExcelSchemaConfig {
  fileName: string;
  sheetName: string;
  headerRowIndex: number;
  columns: string[];
  mapping: AssetExcelColumnMapping;
  updatedAt?: string;
}

export type RequestStatus =
  | 'Diajukan'
  | 'Dikembalikan untuk Dilengkapi'
  | 'Tidak Dapat Diproses'
  | 'Terverifikasi (Menunggu Persetujuan Kasubbag)'
  | 'Ditolak'
  | 'Disetujui (Proses Paraf & Pengesahan Surat Izin)'
  | 'Surat Izin Terbit (Siap Serah Terima)'
  | 'Sedang Dipinjam'
  | 'Menunggu Konfirmasi Pengembalian'
  | 'Selesai / Dikembalikan';

export interface PemohonIdentity {
  nama: string;
  nip: string;
  jabatan: string;
  unitKerja: string;
  nomorWa: string;
  namaAtasanLangsung: string;
}

export interface ExternalApplicantInfo {
  isExternal: true;
  namaLembaga: string;
  alamatLembaga: string;
  nomorSuratPermohonan: string;
  perihalSurat: string;
  jumlahPeserta: string;
  rundownRingkas: string;
  lampiranKeterangan: string;
}

export interface RincianBarang {
  assetId?: string;
  namaSpesifikasiBarang: string;
  nibarEbmd: string;
  jumlahUnit: number;
  kondisi: string;
  keperluan: string;
  waktuMulai: string; // ISO datetime string
  waktuSelesai: string; // ISO datetime string
  lokasiPenggunaan: string;
  keterangan: string;
}

export interface Formulir1Data {
  identitas: PemohonIdentity;
  barang: RincianBarang;
  eksternal?: ExternalApplicantInfo;
  komitmenDicentang: boolean[]; // 6 checkboxes
  tandaTanganPemohon: string; // data URL PNG
  tanggalPengajuan: string;
}

export interface PemeriksaanUnsurItem {
  nomor: number;
  uraian: string;
  hasil: 'Ya' | 'Tidak' | '';
}

export interface Formulir2AData {
  pemeriksaan: PemeriksaanUnsurItem[];
  catatan: string;
  statusVerifikasi: 'Dapat diproses' | 'Dikembalikan untuk dilengkapi' | 'Tidak dapat diproses' | '';
  tandaTanganPengurusBarang: string;
  namaPemeriksa: string;
  nipPemeriksa: string;
  waktuVerifikasi: string;
}

export interface Formulir2BData {
  keputusan: 'Disetujui' | 'Disetujui dengan Syarat' | 'Ditolak' | '';
  alasanAtauSyarat: string;
  tandaTanganKasubbag: string;
  namaPejabat: string;
  nipPejabat: string;
  waktuPersetujuan: string;
}

export interface ParafEntry {
  parafDataUrl: string;
  nama: string;
  nip: string;
  jabatan: string;
  waktu: string;
}

export interface TteData {
  metode: 'TTE' | 'Manual' | '';
  kodeVerifikasi: string;
  hashSha256: string;
  qrPayload: string;
  waktuPengesahan: string;
  namaKepalaDinas: string;
  nipKepalaDinas: string;
  tandaTanganManualUrl?: string;
  catatanKeaslian: string;
}

export interface Formulir3Data {
  nomorSuratIzin: string;
  syaratKhusus: string;
  parafPengurusBarang?: ParafEntry;
  parafKasubbagUmpeg?: ParafEntry;
  parafSekretaris?: ParafEntry;
  pengesahanKepalaDinas?: TteData;
  tanggalTerbit: string;
}

export interface Formulir4AData {
  fotoKondisiAwal: string;
  kondisiFasilitas?: string;
  kelengkapan?: string;
  catatanKondisiAwal: string;
  tandaTanganPengurusBarang: string;
  tandaTanganPemohon: string;
  namaPengurusBarang: string;
  nipPengurusBarang: string;
  namaPenerima: string;
  waktuSerahTerima: string;
}

export interface Formulir4BData {
  fotoKondisiAkhir: string;
  kondisiAkhir?: string;
  kelengkapan?: string;
  catatanKondisiAkhir: string;
  tandaTanganPengurusBarang: string;
  tandaTanganPemohon: string;
  adaInsiden: 'Ya' | 'Tidak' | '';
  uraianKejadian: string;
  tindakanAwal: string;
  namaPengurusBarang: string;
  nipPengurusBarang: string;
  namaPengembali: string;
  waktuPengembalian: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRoleLabel: string;
  action: string;
  detail: string;
  immutable: true;
}

export interface SlaMetrics {
  durasiProsesJamKerja: number;
  durasiLabel: string;
  melewati1HariKerja: boolean;
  terlambatPengembalian: boolean;
  jamKeterlambatan: number;
  statusSla: 'Memenuhi Standar (<= 1 Hari Kerja)' | 'Melewati 1 Hari Kerja' | 'Dalam Proses';
}

export interface LoanRequest {
  id: string;
  nomorPermohonan: string;
  ownerUserId: string;
  ownerBidang: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  handoverAt?: string;
  returnedAt?: string;
  pemohonMarkedReturn?: boolean;
  pemohonMarkedReturnAt?: string;
  formulir1: Formulir1Data;
  formulir2A?: Formulir2AData;
  formulir2B?: Formulir2BData;
  formulir3?: Formulir3Data;
  formulir4A?: Formulir4AData;
  formulir4B?: Formulir4BData;
  activityLog: ActivityLogEntry[];
  sla?: SlaMetrics;
}

export interface AppNotification {
  id: string;
  targetUserId: string;
  targetRole: UserRole;
  requestId: string;
  nomorPermohonan: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
  read: boolean;
}

export interface PublicServiceReminder {
  requestId: string;
  nomorPermohonan: string;
  namaAset: string;
  bidangPemohon: string;
  status: RequestStatus;
  tahapSaatIni: string;
  targetAccountId: string;
  targetRoleLabel: string;
  durasiLabel: string;
  melewati1HariKerja: boolean;
  terlambatPengembalian: boolean;
  ringkasanTindakLanjut: string;
  createdAt?: string;
  waktuMulai?: string;
  waktuSelesai?: string;
}

export interface PublicPortalSummary {
  demoMode: boolean;
  databaseConnected: boolean;
  indikator: {
    standarLayananLabel: string;
    antreanTindakLanjut: number;
    melewati1HariKerja: number;
    keterlambatanPengembalian: number;
    totalPermohonanAktif: number;
    suratIzinTerbit: number;
  };
  pengingatAktif: PublicServiceReminder[];
  akunUjiCoba: PublicUserOption[];
}

export interface TteVerificationResult {
  valid: boolean;
  message: string;
  data?: {
    nomorPermohonan: string;
    nomorSuratIzin: string;
    kodeVerifikasi: string;
    hashSha256: string;
    metode: 'TTE' | 'Manual';
    namaKepalaDinas: string;
    nipKepalaDinas: string;
    waktuPengesahan: string;
    unitPemohon: string;
    namaBarang: string;
    nibarEbmd: string;
    jumlahUnit: number;
    waktuMulai: string;
    waktuSelesai: string;
    lokasiPenggunaan: string;
    catatanKeaslian: string;
  };
}
