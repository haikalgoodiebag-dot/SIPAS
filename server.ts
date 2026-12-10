import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import type {
  ActivityLogEntry,
  AppNotification,
  AssetItem,
  Formulir1Data,
  Formulir2AData,
  Formulir2BData,
  Formulir3Data,
  Formulir4AData,
  Formulir4BData,
  LoanRequest,
  PublicPortalSummary,
  PublicServiceReminder,
  PublicUserOption,
  RequestStatus,
  SlaMetrics,
  TteVerificationResult,
  UserRole,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const HAS_EXTERNAL_DB = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);

interface InternalUser extends PublicUserOption {
  passwordHash: string;
  passwordSalt: string;
  demoPasswordPlain: string;
}

interface AuthenticatedRequest extends Request {
  user?: InternalUser;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return { uid: String(parsed.uid) };
  } catch {
    return null;
  }
}

function isValidImageDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(val) && val.length < 5_000_000;
}

function sanitizeText(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function generateSampleSignatureSvgPngFallback(labelText: string): string {
  return createStrokePngDataUrl(labelText);
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width: number, height: number, pixels: Uint8Array): string {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstIdx = rowStart + 1 + x * 4;
      raw[dstIdx] = pixels[srcIdx];
      raw[dstIdx + 1] = pixels[srcIdx + 1];
      raw[dstIdx + 2] = pixels[srcIdx + 2];
      raw[dstIdx + 3] = pixels[srcIdx + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

function createStrokePngDataUrl(seed: string): string {
  const w = 220;
  const h = 72;
  const pixels = new Uint8Array(w * h * 4);
  // Transparent background
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const drawDot = (cx: number, cy: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const px = Math.round(cx + dx);
          const py = Math.round(cy + dy);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = (py * w + px) * 4;
            pixels[idx] = 15;
            pixels[idx + 1] = 41;
            pixels[idx + 2] = 74;
            pixels[idx + 3] = 255;
          }
        }
      }
    }
  };
  const phase = (hash % 100) / 25;
  for (let t = 0; t <= 160; t++) {
    const u = t / 160;
    const x = 22 + u * 172 + Math.sin(u * 14 + phase) * 8;
    const y = 38 + Math.sin(u * 9 + phase) * 14 + Math.cos(u * 21) * 6;
    drawDot(x, y, 1.4);
  }
  return encodeRgbaToPng(w, h, pixels);
}

function createDemoPhotoPngDataUrl(tintR: number, tintG: number, tintB: number): string {
  const w = 320;
  const h = 200;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const border = x < 8 || x >= w - 8 || y < 8 || y >= h - 8;
      const grid = (x % 40 === 0 || y % 40 === 0) && !border;
      const centerBox = x > 80 && x < 240 && y > 45 && y < 155;
      if (border) {
        pixels[idx] = 15;
        pixels[idx + 1] = 41;
        pixels[idx + 2] = 74;
        pixels[idx + 3] = 255;
      } else if (centerBox) {
        const inner = x > 92 && x < 228 && y > 57 && y < 143;
        pixels[idx] = inner ? Math.min(255, tintR + 40) : tintR;
        pixels[idx + 1] = inner ? Math.min(255, tintG + 40) : tintG;
        pixels[idx + 2] = inner ? Math.min(255, tintB + 40) : tintB;
        pixels[idx + 3] = 255;
      } else {
        pixels[idx] = grid ? 210 : 238;
        pixels[idx + 1] = grid ? 218 : 242;
        pixels[idx + 2] = grid ? 228 : 247;
        pixels[idx + 3] = 255;
      }
    }
  }
  return encodeRgbaToPng(w, h, pixels);
}

// --- SLA & Roman Month Utilities ---
function toRomanMonth(month1Based: number): string {
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  return romans[Math.max(0, Math.min(11, month1Based - 1))] || 'XII';
}

function calculateBusinessHours(startIso: string, endIso: string): number {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0;
  }
  // Standard Indonesian civil service working day: 8 working hours per business day (Mon-Fri 08:00-16:00).
  // Also compute proportional elapsed hours on Mon-Fri if submitted outside office hours so immediate actions remain responsive.
  let totalMinutes = 0;
  const cursor = new Date(start.getTime());
  // Step in 15-minute increments up to max 30 days cap for speed
  const maxEnd = Math.min(end.getTime(), start.getTime() + 1000 * 60 * 60 * 24 * 45);
  while (cursor.getTime() < maxEnd) {
    const day = cursor.getDay(); // 0 Sun .. 6 Sat
    if (day !== 0 && day !== 6) {
      const hour = cursor.getHours();
      if (hour >= 8 && hour < 16) {
        totalMinutes += 15;
      }
    }
    cursor.setTime(cursor.getTime() + 15 * 60 * 1000);
  }
  // Fallback if submitted & processed entirely outside 08:00-16:00 on a weekday: use raw elapsed hours capped cleanly,
  // unless total elapsed calendar hours > 24h on weekdays.
  const rawHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  const workingHours = totalMinutes / 60;
  if (workingHours === 0 && rawHours > 24) {
    return Number((rawHours / 3).toFixed(1));
  }
  return Number(workingHours.toFixed(1));
}

function computeSlaMetrics(req: LoanRequest): SlaMetrics {
  const nowIso = new Date().toISOString();
  const isTerminalBeforeHandover = req.status === 'Ditolak' || req.status === 'Tidak Dapat Diproses';
  const endForSla = req.handoverAt || (isTerminalBeforeHandover ? req.updatedAt : nowIso);
  const workingHours = calculateBusinessHours(req.createdAt, endForSla);
  const rawElapsedHours = Math.max(0, (new Date(endForSla).getTime() - new Date(req.createdAt).getTime()) / 3600000);

  // 1 hari kerja = 8 jam kerja efektif (atau > 24 jam waktu berjalan pada hari kerja)
  const melewati1HariKerja = workingHours > 8 || (rawElapsedHours > 28 && !isTerminalBeforeHandover);

  const due = new Date(req.formulir1.barang.waktuSelesai);
  const returnCheckTime = req.returnedAt ? new Date(req.returnedAt) : new Date();
  const activeBorrowedOrReturned =
    req.status === 'Sedang Dipinjam' ||
    req.status === 'Menunggu Konfirmasi Pengembalian' ||
    req.status === 'Selesai / Dikembalikan';

  let terlambatPengembalian = false;
  let jamKeterlambatan = 0;
  if (activeBorrowedOrReturned && !Number.isNaN(due.getTime()) && returnCheckTime > due) {
    terlambatPengembalian = true;
    jamKeterlambatan = Number(((returnCheckTime.getTime() - due.getTime()) / 3600000).toFixed(1));
  }

  let durasiLabel = `${workingHours} jam kerja`;
  if (workingHours >= 8) {
    const hari = (workingHours / 8).toFixed(1);
    durasiLabel = `${hari} hari kerja (${workingHours} jam)`;
  } else if (workingHours === 0) {
    const mins = Math.max(1, Math.round((new Date(endForSla).getTime() - new Date(req.createdAt).getTime()) / 60000));
    durasiLabel = mins < 60 ? `${mins} menit` : `${(mins / 60).toFixed(1)} jam`;
  }

  let statusSla: SlaMetrics['statusSla'] = 'Dalam Proses';
  if (req.handoverAt) {
    statusSla = melewati1HariKerja ? 'Melewati 1 Hari Kerja' : 'Memenuhi Standar (<= 1 Hari Kerja)';
  } else if (melewati1HariKerja) {
    statusSla = 'Melewati 1 Hari Kerja';
  }

  return {
    durasiProsesJamKerja: workingHours,
    durasiLabel,
    melewati1HariKerja,
    terlambatPengembalian,
    jamKeterlambatan,
    statusSla,
  };
}

function computeCanonicalTteHash(req: LoanRequest, f3: Formulir3Data, kodeVerifikasi: string, waktuPengesahan: string): string {
  const payload = JSON.stringify({
    nomorPermohonan: req.nomorPermohonan,
    nomorSuratIzin: f3.nomorSuratIzin,
    kodeVerifikasi,
    waktuPengesahan,
    pemohonUnit: req.formulir1.identitas.unitKerja,
    namaPemohon: req.formulir1.identitas.nama,
    barang: req.formulir1.barang.namaSpesifikasiBarang,
    nibar: req.formulir1.barang.nibarEbmd,
    jumlah: req.formulir1.barang.jumlahUnit,
    waktuMulai: req.formulir1.barang.waktuMulai,
    waktuSelesai: req.formulir1.barang.waktuSelesai,
    kepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

// --- In-Memory Authoritative Store (Demo Mode when DATABASE_URL unset) ---
let users: InternalUser[] = [];
let assets: AssetItem[] = [];
let requests: LoanRequest[] = [];
let notifications: AppNotification[] = [];
let sequenceCounter = 1;

function createSeedUser(
  id: string,
  username: string,
  nama: string,
  nip: string,
  jabatan: string,
  bidang: string,
  role: UserRole,
  roleLabel: string,
  plainPassword: string
): InternalUser {
  const { hash, salt } = hashPassword(plainPassword);
  return {
    id,
    username,
    nama,
    nip,
    jabatan,
    bidang,
    role,
    roleLabel,
    active: true,
    passwordHash: hash,
    passwordSalt: salt,
    demoPasswordPlain: plainPassword,
  };
}

function toPublicUser(u: InternalUser, includeDemoHint = false): PublicUserOption {
  return {
    id: u.id,
    username: u.username,
    nama: u.nama,
    nip: u.nip,
    jabatan: u.jabatan,
    bidang: u.bidang,
    role: u.role,
    roleLabel: u.roleLabel,
    active: u.active,
    ...(includeDemoHint ? { demoPasswordHint: u.demoPasswordPlain } : {}),
  };
}

function addNotification(
  targetUserId: string,
  targetRole: UserRole,
  req: LoanRequest,
  title: string,
  message: string,
  severity: 'info' | 'warning' | 'critical' = 'info'
) {
  notifications.unshift({
    id: `notif_${crypto.randomUUID().slice(0, 8)}`,
    targetUserId,
    targetRole,
    requestId: req.id,
    nomorPermohonan: req.nomorPermohonan,
    title,
    message,
    severity,
    createdAt: new Date().toISOString(),
    read: false,
  });
}

function findUserByRole(role: UserRole): InternalUser | undefined {
  return users.find((u) => u.role === role && u.active);
}

function getTargetAccountForStatus(req: LoanRequest): { id: string; roleLabel: string; tahap: string; ringkasan: string } {
  switch (req.status) {
    case 'Diajukan': {
      const pb = findUserByRole('pengurus_barang');
      return {
        id: pb?.id || 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 2A — Verifikasi 7 Unsur',
        ringkasan: 'Menunggu pemeriksaan fisik, jadwal, dan verifikasi kelayakan oleh Pengurus Barang.',
      };
    }
    case 'Dikembalikan untuk Dilengkapi': {
      return {
        id: req.ownerUserId,
        roleLabel: req.ownerBidang,
        tahap: 'Perbaikan Formulir 1',
        ringkasan: 'Berkas dikembalikan untuk dilengkapi oleh bidang pemohon.',
      };
    }
    case 'Terverifikasi (Menunggu Persetujuan Kasubbag)': {
      const ku = findUserByRole('kasubbag_umpeg');
      return {
        id: ku?.id || 'u_kasubbag',
        roleLabel: 'Kasubbag Umum & Kepegawaian (HJ. NINA DELWINA, S.I.KOM)',
        tahap: 'Formulir 2B — Persetujuan Pimpinan Unit',
        ringkasan: 'Menunggu keputusan persetujuan dan penetapan syarat khusus.',
      };
    }
    case 'Disetujui (Proses Paraf & Pengesahan Surat Izin)': {
      const f3 = req.formulir3;
      if (!f3?.parafPengurusBarang) {
        const pb = findUserByRole('pengurus_barang');
        return {
          id: pb?.id || 'u_pb',
          roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
          tahap: 'Formulir 3 — Paraf Tahap 1',
          ringkasan: 'Menunggu paraf Pengurus Barang pada draf Surat Izin.',
        };
      }
      if (!f3?.parafKasubbagUmpeg) {
        const ku = findUserByRole('kasubbag_umpeg');
        return {
          id: ku?.id || 'u_kasubbag',
          roleLabel: 'Kasubbag Umum & Kepegawaian (HJ. NINA DELWINA, S.I.KOM)',
          tahap: 'Formulir 3 — Paraf Tahap 2',
          ringkasan: 'Menunggu paraf Kasubbag Umum dan Kepegawaian.',
        };
      }
      if (!f3?.parafSekretaris) {
        const sek = findUserByRole('sekretaris');
        return {
          id: sek?.id || 'u_sekretaris',
          roleLabel: 'Sekretaris Dinas (Dra. Hj. Norhayati, M.AP)',
          tahap: 'Formulir 3 — Paraf Tahap 3',
          ringkasan: 'Menunggu paraf tahap 3 dari Sekretaris sebelum pengesahan Kepala Dinas.',
        };
      }
      const kd = findUserByRole('kepala_dinas');
      return {
        id: kd?.id || 'u_kadis',
        roleLabel: 'Kepala Dinas (WINDIASTI KARTIKA, ST.,MT)',
        tahap: 'Formulir 3 — Pengesahan TTE / Layar',
        ringkasan: 'Menunggu pengesahan akhir Kepala Dinas dan penerbitan Surat Izin.',
      };
    }
    case 'Surat Izin Terbit (Siap Serah Terima)': {
      const pb = findUserByRole('pengurus_barang');
      return {
        id: pb?.id || 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 4A — Serah Terima Aset',
        ringkasan: 'Surat Izin telah terbit. Siap serah terima dengan foto kondisi awal dan tanda tangan kedua pihak.',
      };
    }
    case 'Sedang Dipinjam':
    case 'Menunggu Konfirmasi Pengembalian': {
      const pb = findUserByRole('pengurus_barang');
      return {
        id: pb?.id || 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 4B — Penerimaan Kembali',
        ringkasan:
          req.status === 'Menunggu Konfirmasi Pengembalian'
            ? 'Pemohon telah menandai pengembalian. Menunggu pemeriksaan akhir Pengurus Barang.'
            : 'Fasilitas sedang digunakan. Pantau batas waktu pengembalian.',
      };
    }
    default: {
      return {
        id: req.ownerUserId,
        roleLabel: req.ownerBidang,
        tahap: req.status,
        ringkasan: 'Proses selesai.',
      };
    }
  }
}

function checkScheduleConflict(
  assetId: string | undefined,
  namaBarang: string,
  waktuMulaiIso: string,
  waktuSelesaiIso: string,
  jumlahDiminta: number,
  excludeRequestId?: string
): { conflict: boolean; message: string; conflictingNumbers: string[] } {
  const start = new Date(waktuMulaiIso).getTime();
  const end = new Date(waktuSelesaiIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return { conflict: true, message: 'Rentang waktu selesai harus lebih besar dari waktu mulai.', conflictingNumbers: [] };
  }

  const asset = assetId ? assets.find((a) => a.id === assetId) : assets.find((a) => a.nama.toLowerCase() === namaBarang.toLowerCase());
  const totalStock = asset ? asset.jumlahTotal : 1;

  if (asset && !asset.tersedia) {
    return {
      conflict: true,
      message: `Aset "${asset.nama}" saat ini ditandai tidak tersedia / dalam pemeliharaan.`,
      conflictingNumbers: [],
    };
  }

  if (jumlahDiminta > totalStock) {
    return {
      conflict: true,
      message: `Jumlah unit diminta (${jumlahDiminta}) melebihi total stok tersedia (${totalStock} unit).`,
      conflictingNumbers: [],
    };
  }

  const inactiveStatuses: RequestStatus[] = ['Ditolak', 'Tidak Dapat Diproses', 'Selesai / Dikembalikan'];
  const overlapping = requests.filter((r) => {
    if (excludeRequestId && r.id === excludeRequestId) return false;
    if (inactiveStatuses.includes(r.status)) return false;

    const sameAsset = asset
      ? r.formulir1.barang.assetId === asset.id || r.formulir1.barang.nibarEbmd === asset.nibar
      : r.formulir1.barang.namaSpesifikasiBarang.toLowerCase() === namaBarang.toLowerCase();

    if (!sameAsset) return false;

    const rStart = new Date(r.formulir1.barang.waktuMulai).getTime();
    const rEnd = new Date(r.formulir1.barang.waktuSelesai).getTime();
    return start < rEnd && end > rStart;
  });

  const usedUnits = overlapping.reduce((sum, r) => sum + (Number(r.formulir1.barang.jumlahUnit) || 1), 0);
  if (usedUnits + jumlahDiminta > totalStock) {
    const nums = overlapping.map((o) => o.nomorPermohonan);
    return {
      conflict: true,
      message: `Bentrok jadwal terdeteksi dengan permohonan ${nums.join(', ')}. Sisa kapasitas pada waktu tersebut: ${Math.max(0, totalStock - usedUnits)} unit.`,
      conflictingNumbers: nums,
    };
  }

  return { conflict: false, message: 'Jadwal tersedia dan bebas bentrok.', conflictingNumbers: [] };
}

function getWorkingTimeOffsetIso(workingHoursAgo: number): string {
  // Walk backwards from now during Mon-Fri 08:00-16:00 so demo SLA timers always evaluate accurately
  const d = new Date();
  let remainingMinutes = Math.round(workingHoursAgo * 60);
  if (remainingMinutes <= 0) return d.toISOString();

  // If currently outside office hours, snap to last working minute first if needed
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

function seedDemoData() {
  users = [
    createSeedUser(
      'u_admin',
      'admin.sipas',
      'Administrator Sistem SIPAS',
      '198501012010011001',
      'Administrator Aplikasi BMD',
      'Subbagian Umum dan Kepegawaian',
      'admin',
      'Administrator',
      'Admin#2026'
    ),
    createSeedUser(
      'u_bidang_layanan',
      'bidang.layanan',
      'Bidang Layanan & Pelestarian Bahan Pustaka',
      '198103152008012011',
      'Admin Bidang Layanan & Pelestarian Bahan Pustaka',
      'Bidang Layanan & Pelestarian Bahan Pustaka',
      'pemohon',
      'Pemohon Bidang',
      'Dispersip#2026'
    ),
    createSeedUser(
      'u_bidang_arsip',
      'bidang.arsip',
      'Bidang Pengelolaan & Pelestarian Arsip',
      '198307222009031004',
      'Admin Bidang Pengelolaan & Pelestarian Arsip',
      'Bidang Pengelolaan & Pelestarian Arsip',
      'pemohon',
      'Pemohon Bidang',
      'Dispersip#2026'
    ),
    createSeedUser(
      'u_bidang_pengembangan',
      'bidang.pengembangan',
      'Bidang Pengembangan Perpustakaan & Pembudayaan Kegemaran Membaca',
      '198611082011012009',
      'Admin Bidang Pengembangan Perpustakaan & PKM',
      'Bidang Pengembangan Perpustakaan & Pembudayaan Kegemaran Membaca',
      'pemohon',
      'Pemohon Bidang',
      'Dispersip#2026'
    ),
    createSeedUser(
      'u_bidang_sekretariat',
      'bidang.sekretariat',
      'Sekretariat Dinas',
      '198405192010012007',
      'Admin Sekretariat',
      'Sekretariat',
      'pemohon',
      'Pemohon Bidang',
      'Dispersip#2026'
    ),
    createSeedUser(
      'u_pb',
      'pengurus.barang',
      'Hj. AMINAH, SE',
      '197712102007012018',
      'Pengurus Barang Pengguna',
      'Subbagian Umum dan Kepegawaian',
      'pengurus_barang',
      'Pengurus Barang',
      'Barang#2026'
    ),
    createSeedUser(
      'u_kasubbag',
      'kasubbag.umpeg',
      'HJ. NINA DELWINA, S.I.KOM',
      '198212042009032008',
      'Kepala Subbagian Umum dan Kepegawaian',
      'Subbagian Umum dan Kepegawaian',
      'kasubbag_umpeg',
      'Kasubbag Umum & Kepegawaian',
      'Umpeg#2026'
    ),
    createSeedUser(
      'u_sekretaris',
      'sekretaris.dinas',
      'Dra. Hj. Norhayati, M.AP',
      '197506142000032005',
      'Sekretaris Dinas',
      'Sekretariat',
      'sekretaris',
      'Sekretaris',
      'Sekretaris#2026'
    ),
    createSeedUser(
      'u_kadis',
      'kepala.dinas',
      'WINDIASTI KARTIKA, ST.,MT',
      '196906081997032006',
      'Kepala Dinas Perpustakaan dan Kearsipan',
      'Pimpinan Dinas',
      'kepala_dinas',
      'Kepala Dinas',
      'Kadis#2026'
    ),
  ];

  assets = [
    {
      id: 'ast_01',
      nama: 'Kendaraan Dinas Operasional Roda 4 (Toyota Innova)',
      spesifikasi: 'MPV Operasional DA 1042 PN, BBM sesuai ketentuan tugas luar',
      nibar: '1.3.2.02.01.02.001.001',
      jumlahTotal: 1,
      kondisiDefault: 'Baik',
      kategori: 'Kendaraan dinas',
      lokasiPenyimpanan: 'Garasi Halaman Depo Arsip',
      tersedia: true,
    },
    {
      id: 'ast_02',
      nama: 'Laptop Operasional Lapangan',
      spesifikasi: 'Core i5 Gen-12, RAM 16GB, SSD 512GB, Tas Laptop & Charger',
      nibar: '1.3.2.10.01.02.001.007',
      jumlahTotal: 4,
      kondisiDefault: 'Baik',
      kategori: 'Perangkat komputer/laptop',
      lokasiPenyimpanan: 'Ruang Subbagian Umum & Kepegawaian',
      tersedia: true,
    },
    {
      id: 'ast_03',
      nama: 'Printer Laserjet & Scanner Dokumen Portable',
      spesifikasi: 'Printer duplex A4/F4 + kabel daya, kabel USB, dan toner cadangan',
      nibar: '1.3.2.10.02.03.004.005',
      jumlahTotal: 2,
      kondisiDefault: 'Baik',
      kategori: 'Printer/perangkat pendukung',
      lokasiPenyimpanan: 'Ruang Pengelolaan Arsip',
      tersedia: true,
    },
    {
      id: 'ast_04',
      nama: 'Proyektor LCD Epson EB-X500 & Layar Tripod',
      spesifikasi: '3600 Lumens XGA HDMI + Layar Screen 70x70 inch',
      nibar: '1.3.2.05.02.06.002.004',
      jumlahTotal: 3,
      kondisiDefault: 'Baik',
      kategori: 'Proyektor',
      lokasiPenyimpanan: 'Gudang Perlengkapan Umpeg',
      tersedia: true,
    },
    {
      id: 'ast_05',
      nama: 'Aula / Ruang Rapat Utama Depo Arsip Lantai 2',
      spesifikasi: 'Kapasitas 80 kursi, AC sentral, meja pimpinan, proyektor terpasang',
      nibar: '1.3.3.01.01.01.001.001',
      jumlahTotal: 1,
      kondisiDefault: 'Baik',
      kategori: 'Ruang rapat',
      lokasiPenyimpanan: 'Gedung Depo Arsip Jl. K.S. Tubun Lt. 2',
      tersedia: true,
    },
    {
      id: 'ast_06',
      nama: 'Rumah Dinas / Mess Tamu Dinas Perpustakaan & Kearsipan',
      spesifikasi: 'Unit hunian dinas beserta kelengkapan kunci dan perlengkapan dasar',
      nibar: '1.3.3.01.02.01.002.001',
      jumlahTotal: 1,
      kondisiDefault: 'Baik',
      kategori: 'Rumah dinas',
      lokasiPenyimpanan: 'Komplek Rumah Dinas Pemko Banjarmasin',
      tersedia: true,
    },
    {
      id: 'ast_07',
      nama: 'Perangkat Komunikasi Lapangan (HT / Modem & Router Kegiatan)',
      spesifikasi: '4 unit Handy Talkie UHF + charger dock & 1 unit modem WiFi portable',
      nibar: '1.3.2.06.02.01.003.002',
      jumlahTotal: 2,
      kondisiDefault: 'Baik',
      kategori: 'Peralatan komunikasi',
      lokasiPenyimpanan: 'Gudang Perlengkapan Umpeg',
      tersedia: true,
    },
    {
      id: 'ast_08',
      nama: 'Kamera Mirrorless Dokumentasi & Lensa Kit',
      spesifikasi: 'Kamera 24MP 4K, Lensa 16-50mm, SD Card 64GB, 2 Baterai, Tas',
      nibar: '1.3.2.06.01.02.004.003',
      jumlahTotal: 2,
      kondisiDefault: 'Baik',
      kategori: 'Peralatan dokumentasi',
      lokasiPenyimpanan: 'Lemari Arsip Perlengkapan',
      tersedia: true,
    },
    {
      id: 'ast_09',
      nama: 'Mobil Perpustakaan Keliling & Sistem Tata Suara Operasional',
      spesifikasi: 'Armada box literasi lengkap rak buku, speaker aktif 15 inch & 2 mic wireless',
      nibar: '1.3.2.02.01.04.003.001',
      jumlahTotal: 2,
      kondisiDefault: 'Baik',
      kategori: 'Peralatan operasional',
      lokasiPenyimpanan: 'Pool Armada DISPERSIP',
      tersedia: true,
    },
    {
      id: 'ast_10',
      nama: 'Fasilitas Lainnya (Tenda Kerucut 3x3m, Meja Lipat & Papan Display)',
      spesifikasi: 'Tenda terop pameran + 5 standing frame display + 2 meja lipat HPL',
      nibar: '1.3.2.05.01.05.008.002',
      jumlahTotal: 4,
      kondisiDefault: 'Baik',
      kategori: 'Fasilitas lainnya',
      lokasiPenyimpanan: 'Gudang Halaman Belakang',
      tersedia: true,
    },
  ];

  const now = Date.now();
  const futureStart = (hoursAhead: number) => new Date(now + hoursAhead * 3600000).toISOString();
  const pastHours = (hoursAgo: number) => new Date(now - hoursAgo * 3600000).toISOString();

  const sigPemohon1 = createStrokePngDataUrl('pemohon1');
  const sigPemohon2 = createStrokePngDataUrl('pemohon2');
  const sigPemohon3 = createStrokePngDataUrl('pemohon3');
  const sigPemohon4 = createStrokePngDataUrl('pemohon4');
  const sigPemohon5 = createStrokePngDataUrl('pemohon5');
  const sigPB = createStrokePngDataUrl('hj_aminah');
  const sigKasubbag = createStrokePngDataUrl('hj_nina');
  const parafPB = createStrokePngDataUrl('paraf_aminah');
  const parafKasubbag = createStrokePngDataUrl('paraf_nina');
  const parafSekretaris = createStrokePngDataUrl('paraf_norhayati');
  const photoInitial = createDemoPhotoPngDataUrl(45, 95, 160);
  const photoFinal = createDemoPhotoPngDataUrl(35, 130, 95);

  const checklistAllYes = [
    { nomor: 1, uraian: 'Permohonan lengkap', hasil: 'Ya' as const },
    { nomor: 2, uraian: 'Fasilitas tersedia', hasil: 'Ya' as const },
    { nomor: 3, uraian: 'Tidak terdapat jadwal penggunaan yang bertabrakan', hasil: 'Ya' as const },
    { nomor: 4, uraian: 'Tujuan penggunaan sesuai tugas kedinasan', hasil: 'Ya' as const },
    { nomor: 5, uraian: 'Penggunaan di luar jam kerja', hasil: 'Tidak' as const },
    { nomor: 6, uraian: 'Penggunaan di luar kantor', hasil: 'Tidak' as const },
    { nomor: 7, uraian: 'Memerlukan persetujuan pejabat berwenang', hasil: 'Ya' as const },
  ];

  // Record 001: Surat Izin Terbit (TTE Verified!) - siap serah terima (Formulir 4A) & bisa langsung diuji di Verifikasi TTE!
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
    ownerUserId: 'u_bidang_pengembangan',
    ownerBidang: 'Bidang Pengembangan Perpustakaan & Pembudayaan Kegemaran Membaca',
    status: 'Surat Izin Terbit (Siap Serah Terima)',
    createdAt: req1Created,
    updatedAt: getWorkingTimeOffsetIso(1),
    formulir1: {
      identitas: {
        nama: 'Rahmadani, S.Sos',
        nip: '198611082011012009',
        jabatan: 'Pustakawan Ahli Muda',
        unitKerja: 'Bidang Pengembangan Perpustakaan & Pembudayaan Kegemaran Membaca',
        nomorWa: '081251009988',
        namaAtasanLangsung: 'Kepala Bidang Pengembangan Perpustakaan',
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
    activityLog: [
      {
        id: 'log_101',
        timestamp: req1Created,
        actorName: 'Rahmadani, S.Sos',
        actorRoleLabel: 'Pemohon Bidang',
        action: 'Pengajuan Formulir 1',
        detail: 'Permohonan peminjaman Aula Utama Depo Arsip Lantai 2 diajukan.',
        immutable: true,
      },
      {
        id: 'log_102',
        timestamp: getWorkingTimeOffsetIso(3.5),
        actorName: 'Hj. AMINAH, SE',
        actorRoleLabel: 'Pengurus Barang',
        action: 'Verifikasi Formulir 2A & Paraf Tahap 1',
        detail: 'Hasil verifikasi 7 unsur: Dapat diproses.',
        immutable: true,
      },
      {
        id: 'log_103',
        timestamp: getWorkingTimeOffsetIso(2.5),
        actorName: 'HJ. NINA DELWINA, S.I.KOM',
        actorRoleLabel: 'Kasubbag Umum & Kepegawaian',
        action: 'Persetujuan Formulir 2B & Paraf Tahap 2',
        detail: 'Keputusan: Disetujui dengan Syarat.',
        immutable: true,
      },
      {
        id: 'log_104',
        timestamp: getWorkingTimeOffsetIso(1.5),
        actorName: 'Dra. Hj. Norhayati, M.AP',
        actorRoleLabel: 'Sekretaris Dinas',
        action: 'Paraf Tahap 3 Formulir 3',
        detail: 'Paraf berjenjang Sekretaris dibubuhkan.',
        immutable: true,
      },
      {
        id: 'log_105',
        timestamp: getWorkingTimeOffsetIso(1),
        actorName: 'WINDIASTI KARTIKA, ST.,MT',
        actorRoleLabel: 'Kepala Dinas',
        action: 'Pengesahan TTE Surat Izin (Formulir 3)',
        detail: 'Surat Izin resmi diterbitkan dengan Tanda Tangan Elektronik (TTE).',
        immutable: true,
      },
    ],
  };

  const tteCode1 = 'TTE-DISPERSIP-2026-001A';
  const tteTime1 = getWorkingTimeOffsetIso(1);
  req1F3.pengesahanKepalaDinas = {
    metode: 'TTE',
    kodeVerifikasi: tteCode1,
    hashSha256: computeCanonicalTteHash(req1, req1F3, tteCode1, tteTime1),
    qrPayload: `SIPAS-TTE|${tteCode1}|001/PINJAM/XII/2026`,
    waktuPengesahan: tteTime1,
    namaKepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
    catatanKeaslian:
      'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin dan sah tanpa tanda tangan basah.',
  };

  // Record 002: Sedang Dipinjam & TERLAMBAT PENGEMBALIAN!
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
    ownerUserId: 'u_bidang_layanan',
    ownerBidang: 'Bidang Layanan & Pelestarian Bahan Pustaka',
    status: 'Sedang Dipinjam',
    createdAt: req2Created,
    updatedAt: req2Handover,
    handoverAt: req2Handover,
    formulir1: {
      identitas: {
        nama: 'Muhammad Rizky, A.Md',
        nip: '198904122015031002',
        jabatan: 'Pengelola Bahan Pustaka',
        unitKerja: 'Bidang Layanan & Pelestarian Bahan Pustaka',
        nomorWa: '081348001122',
        namaAtasanLangsung: 'Kepala Bidang Layanan & Pelestarian Bahan Pustaka',
      },
      barang: {
        assetId: 'ast_08',
        namaSpesifikasiBarang: 'Kamera Mirrorless Dokumentasi & Lensa Kit',
        nibarEbmd: '1.3.2.06.01.02.004.003',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Dokumentasi Sosialisasi Layanan Silang Layan Perpustakaan Kecamatan',
        waktuMulai: pastHours(28),
        waktuSelesai: pastHours(5), // Sudah lewat 5 jam -> Terlambat pengembalian!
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
    activityLog: [
      {
        id: 'log_201',
        timestamp: req2Created,
        actorName: 'Muhammad Rizky, A.Md',
        actorRoleLabel: 'Pemohon Bidang',
        action: 'Pengajuan Formulir 1',
        detail: 'Permohonan peminjaman Kamera Mirrorless Dokumentasi diajukan.',
        immutable: true,
      },
      {
        id: 'log_202',
        timestamp: req2Handover,
        actorName: 'Hj. AMINAH, SE',
        actorRoleLabel: 'Pengurus Barang',
        action: 'Serah Terima Aset (Formulir 4A)',
        detail: 'Barang diserahkan kepada pemohon beserta dokumentasi foto kondisi awal.',
        immutable: true,
      },
    ],
  };
  const tteCode2 = 'TTE-DISPERSIP-2026-002B';
  const tteTime2 = getWorkingTimeOffsetIso(14.5);
  req2F3.pengesahanKepalaDinas = {
    metode: 'TTE',
    kodeVerifikasi: tteCode2,
    hashSha256: computeCanonicalTteHash(req2, req2F3, tteCode2, tteTime2),
    qrPayload: `SIPAS-TTE|${tteCode2}|002/PINJAM/XII/2026`,
    waktuPengesahan: tteTime2,
    namaKepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
    catatanKeaslian:
      'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin.',
  };

  // Record 003: Diajukan > 1 Hari Kerja (Melewati batas 1 hari kerja! Menunggu Pengurus Barang)
  const req3Created = getWorkingTimeOffsetIso(11.5); // > 8 jam kerja (1.4 hari kerja)
  const req3: LoanRequest = {
    id: 'req_003',
    nomorPermohonan: '003/PINJAM/XII/2026',
    ownerUserId: 'u_bidang_arsip',
    ownerBidang: 'Bidang Pengelolaan & Pelestarian Arsip',
    status: 'Diajukan',
    createdAt: req3Created,
    updatedAt: req3Created,
    formulir1: {
      identitas: {
        nama: 'Siti Fatimah, S.AP',
        nip: '198307222009031004',
        jabatan: 'Arsiparis Ahli Pertama',
        unitKerja: 'Bidang Pengelolaan & Pelestarian Arsip',
        nomorWa: '085249003344',
        namaAtasanLangsung: 'Kepala Bidang Pengelolaan & Pelestarian Arsip',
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
    activityLog: [
      {
        id: 'log_301',
        timestamp: req3Created,
        actorName: 'Siti Fatimah, S.AP',
        actorRoleLabel: 'Pemohon Bidang',
        action: 'Pengajuan Formulir 1',
        detail: 'Permohonan peminjaman Scanner Arsip Kecepatan Tinggi diajukan.',
        immutable: true,
      },
    ],
  };

  // Record 004: Disetujui Kasubbag, sudah diparaf Pengurus Barang & Kasubbag, MENUNGGU PARAF TAHAP 3 SEKRETARIS
  const req4Created = getWorkingTimeOffsetIso(6);
  const req4: LoanRequest = {
    id: 'req_004',
    nomorPermohonan: '004/PINJAM/XII/2026',
    ownerUserId: 'u_bidang_sekretariat',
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
    activityLog: [
      {
        id: 'log_401',
        timestamp: req4Created,
        actorName: 'Noor Hidayah, SE',
        actorRoleLabel: 'Pemohon Bidang',
        action: 'Pengajuan Formulir 1',
        detail: 'Permohonan peminjaman Kendaraan Dinas Roda 4 diajukan.',
        immutable: true,
      },
      {
        id: 'log_402',
        timestamp: getWorkingTimeOffsetIso(4),
        actorName: 'Hj. AMINAH, SE',
        actorRoleLabel: 'Pengurus Barang',
        action: 'Verifikasi Formulir 2A',
        detail: 'Hasil verifikasi 7 unsur: Dapat diproses.',
        immutable: true,
      },
      {
        id: 'log_403',
        timestamp: getWorkingTimeOffsetIso(3),
        actorName: 'HJ. NINA DELWINA, S.I.KOM',
        actorRoleLabel: 'Kasubbag Umum & Kepegawaian',
        action: 'Persetujuan Formulir 2B',
        detail: 'Keputusan: Disetujui.',
        immutable: true,
      },
      {
        id: 'log_404',
        timestamp: getWorkingTimeOffsetIso(2),
        actorName: 'HJ. NINA DELWINA, S.I.KOM',
        actorRoleLabel: 'Kasubbag Umum & Kepegawaian',
        action: 'Paraf Tahap 2 Formulir 3',
        detail: 'Paraf Pengurus Barang dan Kasubbag Umpeg lengkap, diteruskan ke Sekretaris.',
        immutable: true,
      },
    ],
  };

  // Record 005: Selesai / Dikembalikan (End-to-end complete record)
  const req5Created = getWorkingTimeOffsetIso(42);
  const req5Handover = getWorkingTimeOffsetIso(37); // 5 jam kerja (< 1 hari kerja!)
  const req5Return = getWorkingTimeOffsetIso(28);
  const req5F3: Formulir3Data = {
    nomorSuratIzin: '005/PINJAM/XII/2026',
    syaratKhusus: 'Pastikan kabel HDMI dan remote proyektor dikembalikan dalam tas unit.',
    parafPengurusBarang: {
      parafDataUrl: parafPB,
      nama: 'Hj. AMINAH, SE',
      nip: '197712102007012018',
      jabatan: 'Pengurus Barang',
      waktu: getWorkingTimeOffsetIso(40),
    },
    parafKasubbagUmpeg: {
      parafDataUrl: parafKasubbag,
      nama: 'HJ. NINA DELWINA, S.I.KOM',
      nip: '198212042009032008',
      jabatan: 'Kasubbag Umum dan Kepegawaian',
      waktu: getWorkingTimeOffsetIso(39),
    },
    parafSekretaris: {
      parafDataUrl: parafSekretaris,
      nama: 'Dra. Hj. Norhayati, M.AP',
      nip: '197506142000032005',
      jabatan: 'Sekretaris Dinas',
      waktu: getWorkingTimeOffsetIso(38),
    },
    tanggalTerbit: getWorkingTimeOffsetIso(37.5),
  };
  const req5: LoanRequest = {
    id: 'req_005',
    nomorPermohonan: '005/PINJAM/XII/2026',
    ownerUserId: 'u_bidang_layanan',
    ownerBidang: 'Bidang Layanan & Pelestarian Bahan Pustaka',
    status: 'Selesai / Dikembalikan',
    createdAt: req5Created,
    updatedAt: req5Return,
    handoverAt: req5Handover,
    returnedAt: req5Return,
    pemohonMarkedReturn: true,
    pemohonMarkedReturnAt: getWorkingTimeOffsetIso(28.5),
    formulir1: {
      identitas: {
        nama: 'Dewi Sartika, S.I.Pust',
        nip: '198702102014022003',
        jabatan: 'Pustakawan Pelaksana Lanjutan',
        unitKerja: 'Bidang Layanan & Pelestarian Bahan Pustaka',
        nomorWa: '082155667788',
        namaAtasanLangsung: 'Kepala Bidang Layanan & Pelestarian Bahan Pustaka',
      },
      barang: {
        assetId: 'ast_04',
        namaSpesifikasiBarang: 'Proyektor LCD Epson EB-X500 & Layar Tripod',
        nibarEbmd: '1.3.2.05.02.06.002.004',
        jumlahUnit: 1,
        kondisi: 'Baik',
        keperluan: 'Bimbingan Teknis Pengolahan Bahan Pustaka Sekolah',
        waktuMulai: pastHours(42),
        waktuSelesai: pastHours(24),
        lokasiPenggunaan: 'Ruang Baca Umum Lt. 1',
        keterangan: 'Sudah dikembalikan tepat waktu.',
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: sigPemohon5,
      tanggalPengajuan: req5Created,
    },
    formulir2A: {
      pemeriksaan: checklistAllYes,
      catatan: 'Unit lengkap dan layak.',
      statusVerifikasi: 'Dapat diproses',
      tandaTanganPengurusBarang: sigPB,
      namaPemeriksa: 'Hj. AMINAH, SE',
      nipPemeriksa: '197712102007012018',
      waktuVerifikasi: getWorkingTimeOffsetIso(40),
    },
    formulir2B: {
      keputusan: 'Disetujui',
      alasanAtauSyarat: 'Pastikan kabel HDMI dan remote proyektor dikembalikan dalam tas unit.',
      tandaTanganKasubbag: sigKasubbag,
      namaPejabat: 'HJ. NINA DELWINA, S.I.KOM',
      nipPejabat: '198212042009032008',
      waktuPersetujuan: getWorkingTimeOffsetIso(39),
    },
    formulir3: req5F3,
    formulir4A: {
      fotoKondisiAwal: photoInitial,
      kondisiFasilitas: 'Baik',
      kelengkapan: 'Unit proyektor, kabel daya, kabel HDMI, remote, layar tripod, dan tas',
      catatanKondisiAwal: 'Unit proyektor, kabel daya, kabel HDMI, remote, dan layar tripod lengkap.',
      tandaTanganPengurusBarang: sigPB,
      tandaTanganPemohon: sigPemohon5,
      namaPengurusBarang: 'Hj. AMINAH, SE',
      nipPengurusBarang: '197712102007012018',
      namaPenerima: 'Dewi Sartika, S.I.Pust',
      waktuSerahTerima: req5Handover,
    },
    formulir4B: {
      fotoKondisiAkhir: photoFinal,
      kondisiAkhir: 'Baik',
      kelengkapan: 'Lengkap sesuai daftar serah terima awal',
      catatanKondisiAkhir: 'Dikembalikan lengkap dalam kondisi bersih dan berfungsi normal.',
      tandaTanganPengurusBarang: sigPB,
      tandaTanganPemohon: sigPemohon5,
      adaInsiden: 'Tidak',
      uraianKejadian: '',
      tindakanAwal: '',
      namaPengurusBarang: 'Hj. AMINAH, SE',
      nipPengurusBarang: '197712102007012018',
      namaPengembali: 'Dewi Sartika, S.I.Pust',
      waktuPengembalian: req5Return,
    },
    activityLog: [
      {
        id: 'log_501',
        timestamp: req5Created,
        actorName: 'Dewi Sartika, S.I.Pust',
        actorRoleLabel: 'Pemohon Bidang',
        action: 'Pengajuan Formulir 1',
        detail: 'Permohonan peminjaman Proyektor LCD diajukan.',
        immutable: true,
      },
      {
        id: 'log_502',
        timestamp: req5Handover,
        actorName: 'Hj. AMINAH, SE',
        actorRoleLabel: 'Pengurus Barang',
        action: 'Serah Terima (Formulir 4A)',
        detail: 'Aset diserahkan dalam 5 jam kerja (Memenuhi Standar <= 1 Hari Kerja).',
        immutable: true,
      },
      {
        id: 'log_503',
        timestamp: req5Return,
        actorName: 'Hj. AMINAH, SE',
        actorRoleLabel: 'Pengurus Barang',
        action: 'Penerimaan Kembali (Formulir 4B)',
        detail: 'Aset diterima kembali dalam kondisi baik, tanpa insiden.',
        immutable: true,
      },
    ],
  };
  const tteCode5 = 'TTE-DISPERSIP-2026-005E';
  const tteTime5 = getWorkingTimeOffsetIso(37.5);
  req5F3.pengesahanKepalaDinas = {
    metode: 'TTE',
    kodeVerifikasi: tteCode5,
    hashSha256: computeCanonicalTteHash(req5, req5F3, tteCode5, tteTime5),
    qrPayload: `SIPAS-TTE|${tteCode5}|005/PINJAM/XII/2026`,
    waktuPengesahan: tteTime5,
    namaKepalaDinas: 'WINDIASTI KARTIKA, ST.,MT',
    nipKepalaDinas: '196906081997032006',
    catatanKeaslian:
      'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin.',
  };

  requests = [req3, req4, req1, req2, req5];
  sequenceCounter = 6;
  notifications = [];

  // Seed active notifications matching current state
  addNotification(
    'u_pb',
    'pengurus_barang',
    req3,
    'Permohonan Melewati 1 Hari Kerja',
    `Berkas ${req3.nomorPermohonan} (${req3.ownerBidang}) telah melewati standar 1 hari kerja dan menunggu verifikasi Formulir 2A.`,
    'critical'
  );
  addNotification(
    'u_pb',
    'pengurus_barang',
    req2,
    'Peminjaman Melewati Jadwal Kembali',
    `Aset pada berkas ${req2.nomorPermohonan} melewati batas waktu pengembalian. Segera tindak lanjuti Formulir 4B.`,
    'critical'
  );
  addNotification(
    'u_bidang_layanan',
    'pemohon',
    req2,
    'Pengingat Pengembalian Aset Terlambat',
    `Peminjaman ${req2.nomorPermohonan} (${req2.formulir1.barang.namaSpesifikasiBarang}) telah melewati jadwal kembali. Harap segera kembalikan ke Pengurus Barang.`,
    'critical'
  );
  addNotification(
    'u_sekretaris',
    'sekretaris',
    req4,
    'Menunggu Paraf Tahap 3 Formulir 3',
    `Surat Izin ${req4.nomorPermohonan} telah diparaf Pengurus Barang dan Kasubbag Umpeg, menunggu paraf Sekretaris.`,
    'warning'
  );
  addNotification(
    'u_pb',
    'pengurus_barang',
    req1,
    'Surat Izin Terbit — Siap Serah Terima',
    `Surat Izin ${req1.nomorPermohonan} telah disahkan Kepala Dinas (TTE). Silakan proses Formulir 4A saat penyerahan barang.`,
    'info'
  );
  addNotification(
    'u_bidang_pengembangan',
    'pemohon',
    req1,
    'Surat Izin Resmi Telah Terbit',
    `Permohonan ${req1.nomorPermohonan} telah disahkan Kepala Dinas. Anda dapat mengunduh Surat Izin dan melakukan serah terima dengan Pengurus Barang.`,
    'info'
  );
}

seedDemoData();

function enrichWithSla(req: LoanRequest): LoanRequest {
  return {
    ...req,
    sla: computeSlaMetrics(req),
  };
}

function appendImmutableLog(req: LoanRequest, actor: InternalUser, action: string, detail: string) {
  req.activityLog.push({
    id: `log_${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    actorName: actor.nama,
    actorRoleLabel: actor.roleLabel,
    action,
    detail,
    immutable: true,
  });
}

function nextNomorPermohonan(): string {
  const now = new Date();
  const numStr = String(sequenceCounter++).padStart(3, '0');
  const roman = toRomanMonth(now.getMonth() + 1);
  return `${numStr}/PINJAM/${roman}/${now.getFullYear()}`;
}

// --- Express App Setup ---
const app = express();
app.use(express.json({ limit: '12mb' }));

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  const user = users.find((u) => u.id === verified.uid && u.active);
  if (!user) {
    res.status(401).json({ error: 'Akun pengguna tidak aktif atau tidak ditemukan.' });
    return;
  }
  req.user = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki kewenangan untuk melakukan tindakan ini.' });
      return;
    }
    next();
  };
}

function canViewRequest(user: InternalUser, loan: LoanRequest): boolean {
  if (user.role === 'pemohon') {
    return loan.ownerUserId === user.id || loan.ownerBidang === user.bidang;
  }
  return true;
}

// --- Public Portal Endpoints (Strictly free of employee PII on reminder board) ---
app.get('/api/public/summary', (_req, res) => {
  const enriched = requests.map(enrichWithSla);
  const terminal: RequestStatus[] = ['Ditolak', 'Tidak Dapat Diproses', 'Selesai / Dikembalikan'];
  const active = enriched.filter((r) => !terminal.includes(r.status));
  const antreanTindakLanjut = active.filter((r) => r.status !== 'Sedang Dipinjam').length;
  const melewati1HariKerja = enriched.filter((r) => r.sla?.melewati1HariKerja && !r.handoverAt && !terminal.includes(r.status)).length;
  const keterlambatanPengembalian = active.filter((r) => r.sla?.terlambatPengembalian).length;
  const suratIzinTerbit = enriched.filter((r) => Boolean(r.formulir3?.pengesahanKepalaDinas)).length;

  const pengingatAktif: PublicServiceReminder[] = active.map((r) => {
    const target = getTargetAccountForStatus(r);
    return {
      requestId: r.id,
      nomorPermohonan: r.nomorPermohonan,
      namaAset: r.formulir1.barang.namaSpesifikasiBarang,
      bidangPemohon: r.ownerBidang,
      status: r.status,
      tahapSaatIni: target.tahap,
      targetAccountId: target.id,
      targetRoleLabel: target.roleLabel,
      durasiLabel: r.sla?.durasiLabel || '0 jam',
      melewati1HariKerja: Boolean(r.sla?.melewati1HariKerja),
      terlambatPengembalian: Boolean(r.sla?.terlambatPengembalian),
      ringkasanTindakLanjut: target.ringkasan,
    };
  });

  const summary: PublicPortalSummary = {
    demoMode: !HAS_EXTERNAL_DB,
    databaseConnected: HAS_EXTERNAL_DB,
    indikator: {
      standarLayananLabel: 'Maks. 1 Hari Kerja',
      antreanTindakLanjut,
      melewati1HariKerja,
      keterlambatanPengembalian,
      totalPermohonanAktif: active.length,
      suratIzinTerbit,
    },
    pengingatAktif,
    akunUjiCoba: users.filter((u) => u.active).map((u) => toPublicUser(u, !HAS_EXTERNAL_DB)),
  };
  res.json(summary);
});

app.get('/api/public/verify-tte', (req, res) => {
  const code = sanitizeText(req.query.code, 120);
  const hash = sanitizeText(req.query.hash, 128);
  const qr = sanitizeText(req.query.qr, 240);

  let searchCode = code;
  if (!searchCode && qr) {
    // Format: SIPAS-TTE|<CODE>|<NOMOR> or verification URL ?code=...
    if (qr.includes('SIPAS-TTE|')) {
      const parts = qr.split('|');
      searchCode = parts[1] || '';
    } else if (qr.includes('code=')) {
      const match = qr.match(/code=([^&\s]+)/);
      if (match) searchCode = decodeURIComponent(match[1]);
    } else {
      searchCode = qr;
    }
  }

  if (!searchCode && !hash) {
    res.status(400).json({ valid: false, message: 'Masukkan Kode Verifikasi TTE, Sidik Hash SHA-256, atau data QR Code.' });
    return;
  }

  const found = requests.find((r) => {
    const tte = r.formulir3?.pengesahanKepalaDinas;
    if (!tte) return false;
    if (searchCode && tte.kodeVerifikasi.toUpperCase() === searchCode.toUpperCase()) return true;
    if (hash && tte.hashSha256.toLowerCase() === hash.toLowerCase()) return true;
    return false;
  });

  if (!found || !found.formulir3?.pengesahanKepalaDinas) {
    const invalidRes: TteVerificationResult = {
      valid: false,
      message: 'Kode verifikasi atau sidik SHA-256 tidak ditemukan pada arsip resmi SIPAS DISPERSIP.',
    };
    res.json(invalidRes);
    return;
  }

  const tte = found.formulir3.pengesahanKepalaDinas;
  const recomputedHash = computeCanonicalTteHash(found, found.formulir3, tte.kodeVerifikasi, tte.waktuPengesahan);
  const hashIntact = recomputedHash === tte.hashSha256;

  const result: TteVerificationResult = {
    valid: hashIntact,
    message: hashIntact
      ? 'DOKUMEN SAH & TERVERIFIKASI — Integritas dokumen dan tanda tangan Kepala Dinas sesuai arsip sistem.'
      : 'PERINGATAN INTEGRITAS — Sidik SHA-256 tidak cocok dengan payload dokumen.',
    data: {
      nomorPermohonan: found.nomorPermohonan,
      nomorSuratIzin: found.formulir3.nomorSuratIzin,
      kodeVerifikasi: tte.kodeVerifikasi,
      hashSha256: tte.hashSha256,
      metode: tte.metode === 'Manual' ? 'Manual' : 'TTE',
      namaKepalaDinas: tte.namaKepalaDinas,
      nipKepalaDinas: tte.nipKepalaDinas,
      waktuPengesahan: tte.waktuPengesahan,
      unitPemohon: found.formulir1.identitas.unitKerja,
      namaBarang: found.formulir1.barang.namaSpesifikasiBarang,
      nibarEbmd: found.formulir1.barang.nibarEbmd,
      jumlahUnit: found.formulir1.barang.jumlahUnit,
      waktuMulai: found.formulir1.barang.waktuMulai,
      waktuSelesai: found.formulir1.barang.waktuSelesai,
      lokasiPenggunaan: found.formulir1.barang.lokasiPenggunaan,
      catatanKeaslian: tte.catatanKeaslian,
    },
  };

  res.json(result);
});

// --- Auth Endpoints ---
app.post('/api/auth/login', (req, res) => {
  const userId = sanitizeText(req.body?.userId, 64);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!userId || !password) {
    res.status(400).json({ error: 'Pilih akun pengguna dan masukkan kata sandi.' });
    return;
  }

  const user = users.find((u) => u.id === userId && u.active);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Akun atau kata sandi tidak sesuai. Periksa kembali kredensial Anda.' });
    return;
  }

  const token = signToken(user.id);
  res.json({
    user: {
      ...toPublicUser(user, false),
      token,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: toPublicUser(req.user!, false) });
});

// --- Assets Endpoints ---
app.get('/api/assets', requireAuth, (_req, res) => {
  res.json({ assets });
});

app.post('/api/assets/check-conflict', requireAuth, (req: AuthenticatedRequest, res) => {
  const assetId = sanitizeText(req.body?.assetId, 64) || undefined;
  const namaBarang = sanitizeText(req.body?.namaSpesifikasiBarang, 200);
  const waktuMulai = sanitizeText(req.body?.waktuMulai, 64);
  const waktuSelesai = sanitizeText(req.body?.waktuSelesai, 64);
  const jumlahUnit = Math.max(1, Number(req.body?.jumlahUnit || 1));
  const excludeRequestId = sanitizeText(req.body?.excludeRequestId, 64) || undefined;

  const result = checkScheduleConflict(assetId, namaBarang, waktuMulai, waktuSelesai, jumlahUnit, excludeRequestId);
  res.json(result);
});

// --- Notifications Endpoints ---
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const myNotifs = notifications.filter((n) => n.targetUserId === user.id);
  res.json({ notifications: myNotifs });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  notifications.forEach((n) => {
    if (n.targetUserId === user.id) n.read = true;
  });
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const target = notifications.find((n) => n.id === req.params.id && n.targetUserId === user.id);
  if (target) target.read = true;
  res.json({ ok: true });
});

// --- Loan Requests Endpoints (RBAC Enforced!) ---
app.get('/api/requests', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const visible = requests.filter((r) => canViewRequest(user, r)).map(enrichWithSla);
  res.json({ requests: visible });
});

app.get('/api/requests/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (!canViewRequest(user, found)) {
    res.status(403).json({ error: 'Akses ditolak: Pemohon hanya dapat melihat berkas permohonan milik bidangnya sendiri.' });
    return;
  }
  res.json({ request: enrichWithSla(found) });
});

// Formulir 1 Create
app.post('/api/requests', requireAuth, requireRole('pemohon', 'admin'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const f1 = req.body?.formulir1 as Formulir1Data | undefined;
  if (!f1 || !f1.identitas || !f1.barang) {
    res.status(400).json({ error: 'Data Formulir 1 tidak lengkap.' });
    return;
  }

  const nama = sanitizeText(f1.identitas.nama, 150);
  const nip = sanitizeText(f1.identitas.nip, 50);
  const jabatan = sanitizeText(f1.identitas.jabatan, 150);
  const unitKerja = sanitizeText(f1.identitas.unitKerja, 200) || user.bidang;
  const nomorWa = sanitizeText(f1.identitas.nomorWa, 40);
  const namaAtasanLangsung = sanitizeText(f1.identitas.namaAtasanLangsung, 150);

  const namaSpesifikasiBarang = sanitizeText(f1.barang.namaSpesifikasiBarang, 300);
  const nibarEbmd = sanitizeText(f1.barang.nibarEbmd, 80);
  const jumlahUnit = Math.max(1, Math.min(50, Number(f1.barang.jumlahUnit || 1)));
  const kondisi = sanitizeText(f1.barang.kondisi, 80) || 'Baik';
  const keperluan = sanitizeText(f1.barang.keperluan, 500);
  const waktuMulai = sanitizeText(f1.barang.waktuMulai, 64);
  const waktuSelesai = sanitizeText(f1.barang.waktuSelesai, 64);
  const lokasiPenggunaan = sanitizeText(f1.barang.lokasiPenggunaan, 200);
  const keterangan = sanitizeText(f1.barang.keterangan, 500);
  const assetId = sanitizeText(f1.barang.assetId, 64) || undefined;

  if (!nama || !nip || !jabatan || !unitKerja || !nomorWa || !namaAtasanLangsung) {
    res.status(400).json({ error: 'Seluruh kolom identitas pemohon (a–f) wajib diisi.' });
    return;
  }
  if (!namaSpesifikasiBarang || !nibarEbmd || !keperluan || !waktuMulai || !waktuSelesai || !lokasiPenggunaan) {
    res.status(400).json({ error: 'Rincian barang, NIBAR, keperluan, waktu, dan lokasi wajib diisi.' });
    return;
  }
  if (!Array.isArray(f1.komitmenDicentang) || f1.komitmenDicentang.length !== 6 || !f1.komitmenDicentang.every(Boolean)) {
    res.status(400).json({ error: 'Seluruh 6 butir pernyataan komitmen wajib dicentang.' });
    return;
  }
  if (!isValidImageDataUrl(f1.tandaTanganPemohon)) {
    res.status(400).json({ error: 'Tanda tangan pemohon di layar wajib dibubuhkan dengan format gambar valid.' });
    return;
  }

  const conflictCheck = checkScheduleConflict(assetId, namaSpesifikasiBarang, waktuMulai, waktuSelesai, jumlahUnit);
  if (conflictCheck.conflict) {
    res.status(409).json({ error: conflictCheck.message });
    return;
  }

  const nowIso = new Date().toISOString();
  const nomorPermohonan = nextNomorPermohonan();
  const newReq: LoanRequest = {
    id: `req_${crypto.randomUUID().slice(0, 8)}`,
    nomorPermohonan,
    ownerUserId: user.id,
    ownerBidang: user.role === 'pemohon' ? user.bidang : unitKerja,
    status: 'Diajukan',
    createdAt: nowIso,
    updatedAt: nowIso,
    formulir1: {
      identitas: { nama, nip, jabatan, unitKerja, nomorWa, namaAtasanLangsung },
      barang: {
        assetId,
        namaSpesifikasiBarang,
        nibarEbmd,
        jumlahUnit,
        kondisi,
        keperluan,
        waktuMulai,
        waktuSelesai,
        lokasiPenggunaan,
        keterangan,
      },
      komitmenDicentang: [true, true, true, true, true, true],
      tandaTanganPemohon: f1.tandaTanganPemohon,
      tanggalPengajuan: nowIso,
    },
    activityLog: [],
  };

  appendImmutableLog(
    newReq,
    user,
    'Pengajuan Formulir 1',
    `Permohonan ${nomorPermohonan} untuk "${namaSpesifikasiBarang}" (${jumlahUnit} unit) diajukan.`
  );

  requests.unshift(newReq);

  const pb = findUserByRole('pengurus_barang');
  if (pb) {
    addNotification(
      pb.id,
      'pengurus_barang',
      newReq,
      'Permohonan Peminjaman Baru (Formulir 1)',
      `${newReq.ownerBidang} mengajukan ${nomorPermohonan} (${namaSpesifikasiBarang}). Harap verifikasi Formulir 2A dalam <= 1 hari kerja.`,
      'info'
    );
  }

  res.status(201).json({ request: enrichWithSla(newReq) });
});

// Formulir 1 Edit (Only when Diajukan or Dikembalikan untuk Dilengkapi, by owner bidang / admin)
app.put('/api/requests/:id/formulir1', requireAuth, requireRole('pemohon', 'admin'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (!canViewRequest(user, found)) {
    res.status(403).json({ error: 'Anda tidak berhak mengubah permohonan bidang lain.' });
    return;
  }
  if (found.status !== 'Diajukan' && found.status !== 'Dikembalikan untuk Dilengkapi') {
    res.status(400).json({ error: 'Formulir 1 hanya dapat diubah saat status Diajukan atau Dikembalikan untuk Dilengkapi.' });
    return;
  }

  const f1 = req.body?.formulir1 as Formulir1Data | undefined;
  if (!f1 || !f1.identitas || !f1.barang) {
    res.status(400).json({ error: 'Data Formulir 1 tidak lengkap.' });
    return;
  }
  if (!Array.isArray(f1.komitmenDicentang) || f1.komitmenDicentang.length !== 6 || !f1.komitmenDicentang.every(Boolean)) {
    res.status(400).json({ error: 'Seluruh 6 butir pernyataan komitmen wajib dicentang.' });
    return;
  }
  if (!isValidImageDataUrl(f1.tandaTanganPemohon)) {
    res.status(400).json({ error: 'Tanda tangan pemohon di layar wajib dibubuhkan.' });
    return;
  }

  const assetId = sanitizeText(f1.barang.assetId, 64) || undefined;
  const namaBarang = sanitizeText(f1.barang.namaSpesifikasiBarang, 300);
  const jumlahUnit = Math.max(1, Math.min(50, Number(f1.barang.jumlahUnit || 1)));
  const waktuMulai = sanitizeText(f1.barang.waktuMulai, 64);
  const waktuSelesai = sanitizeText(f1.barang.waktuSelesai, 64);

  const conflictCheck = checkScheduleConflict(assetId, namaBarang, waktuMulai, waktuSelesai, jumlahUnit, found.id);
  if (conflictCheck.conflict) {
    res.status(409).json({ error: conflictCheck.message });
    return;
  }

  const wasReturnedForFix = found.status === 'Dikembalikan untuk Dilengkapi';
  const nowIso = new Date().toISOString();

  found.formulir1 = {
    identitas: {
      nama: sanitizeText(f1.identitas.nama, 150),
      nip: sanitizeText(f1.identitas.nip, 50),
      jabatan: sanitizeText(f1.identitas.jabatan, 150),
      unitKerja: sanitizeText(f1.identitas.unitKerja, 200) || found.ownerBidang,
      nomorWa: sanitizeText(f1.identitas.nomorWa, 40),
      namaAtasanLangsung: sanitizeText(f1.identitas.namaAtasanLangsung, 150),
    },
    barang: {
      assetId,
      namaSpesifikasiBarang: namaBarang,
      nibarEbmd: sanitizeText(f1.barang.nibarEbmd, 80),
      jumlahUnit,
      kondisi: sanitizeText(f1.barang.kondisi, 80) || 'Baik',
      keperluan: sanitizeText(f1.barang.keperluan, 500),
      waktuMulai,
      waktuSelesai,
      lokasiPenggunaan: sanitizeText(f1.barang.lokasiPenggunaan, 200),
      keterangan: sanitizeText(f1.barang.keterangan, 500),
    },
    komitmenDicentang: [true, true, true, true, true, true],
    tandaTanganPemohon: f1.tandaTanganPemohon,
    tanggalPengajuan: found.formulir1.tanggalPengajuan,
  };
  found.status = 'Diajukan';
  found.updatedAt = nowIso;

  appendImmutableLog(
    found,
    user,
    wasReturnedForFix ? 'Perbaikan & Pengajuan Ulang Formulir 1' : 'Pembaruan Manual Formulir 1',
    `Data Formulir 1 diperbarui oleh ${user.nama}.`
  );

  if (wasReturnedForFix) {
    const pb = findUserByRole('pengurus_barang');
    if (pb) {
      addNotification(
        pb.id,
        'pengurus_barang',
        found,
        'Perbaikan Formulir 1 Diajukan Ulang',
        `Berkas ${found.nomorPermohonan} telah dilengkapi pemohon dan siap diverifikasi ulang pada Formulir 2A.`,
        'info'
      );
    }
  }

  res.json({ request: enrichWithSla(found) });
});

// Formulir 2A (Pengurus Barang)
app.post('/api/requests/:id/formulir2a', requireAuth, requireRole('pengurus_barang'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (found.status !== 'Diajukan' && found.status !== 'Dikembalikan untuk Dilengkapi') {
    res.status(400).json({ error: 'Verifikasi Formulir 2A hanya dapat dilakukan pada berkas berstatus Diajukan.' });
    return;
  }

  const body = req.body as Partial<Formulir2AData>;
  if (!Array.isArray(body.pemeriksaan) || body.pemeriksaan.length !== 7 || body.pemeriksaan.some((p) => p.hasil !== 'Ya' && p.hasil !== 'Tidak')) {
    res.status(400).json({ error: 'Seluruh 7 unsur pemeriksaan wajib diisi dengan pilihan Ya atau Tidak.' });
    return;
  }
  if (
    body.statusVerifikasi !== 'Dapat diproses' &&
    body.statusVerifikasi !== 'Dikembalikan untuk dilengkapi' &&
    body.statusVerifikasi !== 'Tidak dapat diproses'
  ) {
    res.status(400).json({ error: 'Pilih status verifikasi yang valid.' });
    return;
  }
  if (!isValidImageDataUrl(body.tandaTanganPengurusBarang)) {
    res.status(400).json({ error: 'Tanda tangan Pengurus Barang di layar wajib dibubuhkan.' });
    return;
  }

  const nowIso = new Date().toISOString();
  found.formulir2A = {
    pemeriksaan: body.pemeriksaan.map((p, idx) => ({
      nomor: idx + 1,
      uraian: sanitizeText(p.uraian, 300),
      hasil: p.hasil === 'Ya' ? 'Ya' : 'Tidak',
    })),
    catatan: sanitizeText(body.catatan, 800),
    statusVerifikasi: body.statusVerifikasi,
    tandaTanganPengurusBarang: body.tandaTanganPengurusBarang,
    namaPemeriksa: user.nama,
    nipPemeriksa: user.nip,
    waktuVerifikasi: nowIso,
  };

  if (body.statusVerifikasi === 'Dapat diproses') {
    found.status = 'Terverifikasi (Menunggu Persetujuan Kasubbag)';
    const ku = findUserByRole('kasubbag_umpeg');
    if (ku) {
      addNotification(
        ku.id,
        'kasubbag_umpeg',
        found,
        'Menunggu Persetujuan Formulir 2B',
        `Berkas ${found.nomorPermohonan} telah diverifikasi Pengurus Barang (Dapat diproses).`,
        'info'
      );
    }
  } else if (body.statusVerifikasi === 'Dikembalikan untuk dilengkapi') {
    found.status = 'Dikembalikan untuk Dilengkapi';
    addNotification(
      found.ownerUserId,
      'pemohon',
      found,
      'Permohonan Dikembalikan untuk Dilengkapi',
      `Berkas ${found.nomorPermohonan} dikembalikan Pengurus Barang. Catatan: ${found.formulir2A.catatan || 'Harap periksa kelengkapan formulir.'}`,
      'warning'
    );
  } else {
    found.status = 'Tidak Dapat Diproses';
    addNotification(
      found.ownerUserId,
      'pemohon',
      found,
      'Permohonan Tidak Dapat Diproses',
      `Berkas ${found.nomorPermohonan} dinyatakan tidak dapat diproses oleh Pengurus Barang.`,
      'critical'
    );
  }

  found.updatedAt = nowIso;
  appendImmutableLog(
    found,
    user,
    'Verifikasi Formulir 2A',
    `Status verifikasi: ${body.statusVerifikasi}. ${found.formulir2A.catatan ? `Catatan: ${found.formulir2A.catatan}` : ''}`
  );

  res.json({ request: enrichWithSla(found) });
});

// Formulir 2B (Kasubbag Umum & Kepegawaian)
app.post('/api/requests/:id/formulir2b', requireAuth, requireRole('kasubbag_umpeg'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (found.status !== 'Terverifikasi (Menunggu Persetujuan Kasubbag)') {
    res.status(400).json({ error: 'Formulir 2B hanya dapat diisi setelah Pengurus Barang menyatakan Dapat diproses.' });
    return;
  }

  const body = req.body as Partial<Formulir2BData>;
  if (body.keputusan !== 'Disetujui' && body.keputusan !== 'Disetujui dengan Syarat' && body.keputusan !== 'Ditolak') {
    res.status(400).json({ error: 'Pilih keputusan persetujuan yang valid.' });
    return;
  }
  if (!isValidImageDataUrl(body.tandaTanganKasubbag)) {
    res.status(400).json({ error: 'Tanda tangan Kasubbag Umum & Kepegawaian di layar wajib dibubuhkan.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const alasanAtauSyarat = sanitizeText(body.alasanAtauSyarat, 800);
  found.formulir2B = {
    keputusan: body.keputusan,
    alasanAtauSyarat,
    tandaTanganKasubbag: body.tandaTanganKasubbag,
    namaPejabat: user.nama,
    nipPejabat: user.nip,
    waktuPersetujuan: nowIso,
  };

  if (body.keputusan === 'Ditolak') {
    found.status = 'Ditolak';
    addNotification(
      found.ownerUserId,
      'pemohon',
      found,
      'Permohonan Ditolak (Formulir 2B)',
      `Permohonan ${found.nomorPermohonan} ditolak oleh Kasubbag Umum & Kepegawaian. Alasan: ${alasanAtauSyarat || '-'}`,
      'critical'
    );
  } else {
    found.status = 'Disetujui (Proses Paraf & Pengesahan Surat Izin)';
    found.formulir3 = {
      nomorSuratIzin: found.nomorPermohonan,
      syaratKhusus: alasanAtauSyarat || 'Gunakan fasilitas dengan penuh tanggung jawab dan kembalikan tepat waktu.',
      tanggalTerbit: '',
    };
    const pb = findUserByRole('pengurus_barang');
    if (pb) {
      addNotification(
        pb.id,
        'pengurus_barang',
        found,
        'Draf Surat Izin Siap Paraf Tahap 1',
        `Permohonan ${found.nomorPermohonan} disetujui Kasubbag Umpeg. Mohon bubuhkan paraf tahap 1 pada Formulir 3.`,
        'info'
      );
    }
  }

  found.updatedAt = nowIso;
  appendImmutableLog(
    found,
    user,
    'Persetujuan Formulir 2B',
    `Keputusan: ${body.keputusan}. ${alasanAtauSyarat ? `Keterangan/Syarat: ${alasanAtauSyarat}` : ''}`
  );

  res.json({ request: enrichWithSla(found) });
});

// Formulir 3 Paraf Berjenjang (Tahap 1: Pengurus Barang, Tahap 2: Kasubbag Umpeg, Tahap 3: Sekretaris)
app.post(
  '/api/requests/:id/formulir3/paraf',
  requireAuth,
  requireRole('pengurus_barang', 'kasubbag_umpeg', 'sekretaris'),
  (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const found = requests.find((r) => r.id === req.params.id);
    if (!found || !found.formulir3) {
      res.status(404).json({ error: 'Draf Formulir 3 belum tersedia untuk permohonan ini.' });
      return;
    }
    if (found.status !== 'Disetujui (Proses Paraf & Pengesahan Surat Izin)') {
      res.status(400).json({ error: 'Paraf hanya dapat dibubuhkan saat status dalam proses paraf Formulir 3.' });
      return;
    }

    const parafDataUrl = req.body?.parafDataUrl;
    if (!isValidImageDataUrl(parafDataUrl)) {
      res.status(400).json({ error: 'Goresan paraf di layar wajib dibubuhkan.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const f3 = found.formulir3;

    if (user.role === 'pengurus_barang') {
      f3.parafPengurusBarang = {
        parafDataUrl,
        nama: user.nama,
        nip: user.nip,
        jabatan: 'Pengurus Barang',
        waktu: nowIso,
      };
      appendImmutableLog(found, user, 'Paraf Tahap 1 Formulir 3', 'Paraf Pengurus Barang dibubuhkan.');
      const ku = findUserByRole('kasubbag_umpeg');
      if (ku) {
        addNotification(
          ku.id,
          'kasubbag_umpeg',
          found,
          'Menunggu Paraf Tahap 2 Formulir 3',
          `Surat Izin ${found.nomorPermohonan} telah diparaf Pengurus Barang. Mohon paraf Kasubbag Umpeg.`,
          'info'
        );
      }
    } else if (user.role === 'kasubbag_umpeg') {
      if (!f3.parafPengurusBarang) {
        res.status(400).json({ error: 'Paraf Tahap 1 (Pengurus Barang) harus dibubuhkan terlebih dahulu.' });
        return;
      }
      f3.parafKasubbagUmpeg = {
        parafDataUrl,
        nama: user.nama,
        nip: user.nip,
        jabatan: 'Kasubbag Umum dan Kepegawaian',
        waktu: nowIso,
      };
      appendImmutableLog(found, user, 'Paraf Tahap 2 Formulir 3', 'Paraf Kasubbag Umum & Kepegawaian dibubuhkan.');
      const sek = findUserByRole('sekretaris');
      if (sek) {
        addNotification(
          sek.id,
          'sekretaris',
          found,
          'Menunggu Paraf Tahap 3 Formulir 3',
          `Surat Izin ${found.nomorPermohonan} menunggu paraf tahap 3 dari Sekretaris Dinas.`,
          'info'
        );
      }
    } else if (user.role === 'sekretaris') {
      if (!f3.parafPengurusBarang || !f3.parafKasubbagUmpeg) {
        res.status(400).json({ error: 'Paraf Pengurus Barang dan Kasubbag Umpeg wajib lengkap sebelum paraf tahap 3 Sekretaris.' });
        return;
      }
      f3.parafSekretaris = {
        parafDataUrl,
        nama: user.nama,
        nip: user.nip,
        jabatan: 'Sekretaris Dinas',
        waktu: nowIso,
      };
      appendImmutableLog(found, user, 'Paraf Tahap 3 Formulir 3', 'Paraf Sekretaris Dinas dibubuhkan. Siap pengesahan Kepala Dinas.');
      const kd = findUserByRole('kepala_dinas');
      if (kd) {
        addNotification(
          kd.id,
          'kepala_dinas',
          found,
          'Surat Izin Menunggu Pengesahan Akhir',
          `Seluruh 3 paraf berjenjang pada ${found.nomorPermohonan} telah lengkap. Menunggu pengesahan TTE/manual Kepala Dinas.`,
          'warning'
        );
      }
    }

    found.updatedAt = nowIso;
    res.json({ request: enrichWithSla(found) });
  }
);

// Formulir 3 Pengesahan Akhir Kepala Dinas (TTE or Manual Signature)
app.post('/api/requests/:id/formulir3/pengesahan', requireAuth, requireRole('kepala_dinas'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found || !found.formulir3) {
    res.status(404).json({ error: 'Draf Formulir 3 tidak ditemukan.' });
    return;
  }
  if (found.status !== 'Disetujui (Proses Paraf & Pengesahan Surat Izin)') {
    res.status(400).json({ error: 'Permohonan tidak berada pada tahap pengesahan Kepala Dinas.' });
    return;
  }

  const f3 = found.formulir3;
  if (!f3.parafPengurusBarang || !f3.parafKasubbagUmpeg || !f3.parafSekretaris) {
    res.status(400).json({ error: 'Seluruh 3 paraf berjenjang (Pengurus Barang, Kasubbag Umpeg, Sekretaris) wajib lengkap sebelum pengesahan Kepala Dinas.' });
    return;
  }

  const metode = req.body?.metode === 'Manual' ? 'Manual' : 'TTE';
  const tandaTanganManualUrl = req.body?.tandaTanganManualUrl;
  if (metode === 'Manual' && !isValidImageDataUrl(tandaTanganManualUrl)) {
    res.status(400).json({ error: 'Tanda tangan layar wajib dibubuhkan bila memilih metode pengesahan manual.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const shortHex = crypto.randomBytes(3).toString('hex').toUpperCase();
  const kodeVerifikasi = `TTE-DISPERSIP-${new Date().getFullYear()}-${shortHex}`;
  const hashSha256 = computeCanonicalTteHash(found, f3, kodeVerifikasi, nowIso);

  f3.pengesahanKepalaDinas = {
    metode,
    kodeVerifikasi,
    hashSha256,
    qrPayload: `SIPAS-TTE|${kodeVerifikasi}|${f3.nomorSuratIzin}`,
    waktuPengesahan: nowIso,
    namaKepalaDinas: user.nama,
    nipKepalaDinas: user.nip,
    ...(metode === 'Manual' ? { tandaTanganManualUrl } : {}),
    catatanKeaslian:
      metode === 'TTE'
        ? 'Dokumen ini telah ditandatangani secara elektronik (TTE) oleh Kepala Dinas Perpustakaan dan Kearsipan Kota Banjarmasin dan sah tanpa tanda tangan basah.'
        : 'Dokumen ini telah disahkan melalui tanda tangan layar Kepala Dinas dan tercatat dengan kode verifikasi integritas SHA-256.',
  };
  f3.tanggalTerbit = nowIso;
  found.status = 'Surat Izin Terbit (Siap Serah Terima)';
  found.updatedAt = nowIso;

  appendImmutableLog(
    found,
    user,
    `Pengesahan Surat Izin (${metode})`,
    `Surat Izin ${f3.nomorSuratIzin} resmi diterbitkan. Kode Verifikasi: ${kodeVerifikasi}.`
  );

  const pb = findUserByRole('pengurus_barang');
  if (pb) {
    addNotification(
      pb.id,
      'pengurus_barang',
      found,
      'Surat Izin Terbit — Siap Serah Terima',
      `Surat Izin ${found.nomorPermohonan} telah disahkan Kepala Dinas. Laksanakan serah terima Formulir 4A.`,
      'info'
    );
  }
  addNotification(
    found.ownerUserId,
    'pemohon',
    found,
    'Surat Izin Resmi Telah Terbit',
    `Permohonan ${found.nomorPermohonan} telah disahkan Kepala Dinas (${metode}). Silakan lakukan serah terima aset dengan Pengurus Barang.`,
    'info'
  );

  res.json({ request: enrichWithSla(found) });
});

// Formulir 4A (Serah Terima — Pengurus Barang)
app.post('/api/requests/:id/formulir4a', requireAuth, requireRole('pengurus_barang'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (found.status !== 'Surat Izin Terbit (Siap Serah Terima)') {
    res.status(400).json({ error: 'Serah terima Formulir 4A hanya dapat dilakukan setelah Surat Izin (Formulir 3) resmi terbit.' });
    return;
  }

  const body = req.body as Partial<Formulir4AData>;
  if (!isValidImageDataUrl(body.fotoKondisiAwal)) {
    res.status(400).json({ error: 'Foto kondisi awal aset wajib dilampirkan (PNG/JPG/WEBP).' });
    return;
  }
  if (!isValidImageDataUrl(body.tandaTanganPengurusBarang) || !isValidImageDataUrl(body.tandaTanganPemohon)) {
    res.status(400).json({ error: 'Tanda tangan kedua pihak (Pengurus Barang & Pemohon) wajib dibubuhkan di layar.' });
    return;
  }

  const nowIso = new Date().toISOString();
  found.formulir4A = {
    fotoKondisiAwal: body.fotoKondisiAwal,
    kondisiFasilitas: sanitizeText(body.kondisiFasilitas, 120) || 'Baik',
    kelengkapan: sanitizeText(body.kelengkapan, 300) || 'Lengkap',
    catatanKondisiAwal: sanitizeText(body.catatanKondisiAwal, 600) || 'Kondisi awal lengkap dan laik guna.',
    tandaTanganPengurusBarang: body.tandaTanganPengurusBarang,
    tandaTanganPemohon: body.tandaTanganPemohon,
    namaPengurusBarang: user.nama,
    nipPengurusBarang: user.nip,
    namaPenerima: sanitizeText(body.namaPenerima, 150) || found.formulir1.identitas.nama,
    waktuSerahTerima: nowIso,
  };
  found.handoverAt = nowIso;
  found.status = 'Sedang Dipinjam';
  found.updatedAt = nowIso;

  appendImmutableLog(
    found,
    user,
    'Berita Acara Serah Terima (Formulir 4A)',
    `Aset diserahkan kepada ${found.formulir4A.namaPenerima} disertai foto kondisi awal dan tanda tangan kedua pihak.`
  );

  addNotification(
    found.ownerUserId,
    'pemohon',
    found,
    'Serah Terima Aset Selesai (Formulir 4A)',
    `Aset pada permohonan ${found.nomorPermohonan} telah diserahterimakan. Mohon kembalikan tepat waktu sesuai jadwal.`,
    'info'
  );

  res.json({ request: enrichWithSla(found) });
});

// Pemohon Tandai Pengembalian
app.post('/api/requests/:id/mark-return', requireAuth, requireRole('pemohon'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (!canViewRequest(user, found)) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke permohonan bidang lain.' });
    return;
  }
  if (found.status !== 'Sedang Dipinjam') {
    res.status(400).json({ error: 'Hanya peminjaman berstatus Sedang Dipinjam yang dapat ditandai pengembalian.' });
    return;
  }

  const nowIso = new Date().toISOString();
  found.pemohonMarkedReturn = true;
  found.pemohonMarkedReturnAt = nowIso;
  found.status = 'Menunggu Konfirmasi Pengembalian';
  found.updatedAt = nowIso;

  appendImmutableLog(
    found,
    user,
    'Penandaan Pengembalian oleh Pemohon',
    `Pemohon (${found.ownerBidang}) menandai aset siap/telah dikembalikan ke Pengurus Barang.`
  );

  const pb = findUserByRole('pengurus_barang');
  if (pb) {
    addNotification(
      pb.id,
      'pengurus_barang',
      found,
      'Pemohon Menandai Pengembalian Aset',
      `${found.ownerBidang} menandai pengembalian untuk ${found.nomorPermohonan}. Laksanakan pemeriksaan Formulir 4B.`,
      'warning'
    );
  }

  res.json({ request: enrichWithSla(found) });
});

// Formulir 4B (Penerimaan Kembali & Pencatatan Insiden — Pengurus Barang)
app.post('/api/requests/:id/formulir4b', requireAuth, requireRole('pengurus_barang'), (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const found = requests.find((r) => r.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
    return;
  }
  if (found.status !== 'Sedang Dipinjam' && found.status !== 'Menunggu Konfirmasi Pengembalian') {
    res.status(400).json({ error: 'Penerimaan kembali Formulir 4B hanya berlaku untuk aset yang sedang dipinjam.' });
    return;
  }

  const body = req.body as Partial<Formulir4BData>;
  if (!isValidImageDataUrl(body.fotoKondisiAkhir)) {
    res.status(400).json({ error: 'Foto kondisi akhir aset wajib dilampirkan (PNG/JPG/WEBP).' });
    return;
  }
  if (!isValidImageDataUrl(body.tandaTanganPengurusBarang) || !isValidImageDataUrl(body.tandaTanganPemohon)) {
    res.status(400).json({ error: 'Tanda tangan kedua pihak (Pengurus Barang & Pemohon) wajib dibubuhkan di layar.' });
    return;
  }
  if (body.adaInsiden !== 'Ya' && body.adaInsiden !== 'Tidak') {
    res.status(400).json({ error: 'Pilih pencatatan insiden (Ya atau Tidak).' });
    return;
  }

  const uraianKejadian = sanitizeText(body.uraianKejadian, 800);
  const tindakanAwal = sanitizeText(body.tindakanAwal, 800);
  if (body.adaInsiden === 'Ya' && (!uraianKejadian || !tindakanAwal)) {
    res.status(400).json({ error: 'Jika terdapat insiden (Ya), uraian kejadian dan tindakan awal wajib diisi.' });
    return;
  }

  const nowIso = new Date().toISOString();
  found.formulir4B = {
    fotoKondisiAkhir: body.fotoKondisiAkhir,
    kondisiAkhir: sanitizeText(body.kondisiAkhir, 120) || 'Baik',
    kelengkapan: sanitizeText(body.kelengkapan, 300) || 'Lengkap',
    catatanKondisiAkhir: sanitizeText(body.catatanKondisiAkhir, 600) || 'Barang telah diperiksa kembali.',
    tandaTanganPengurusBarang: body.tandaTanganPengurusBarang,
    tandaTanganPemohon: body.tandaTanganPemohon,
    adaInsiden: body.adaInsiden,
    uraianKejadian,
    tindakanAwal,
    namaPengurusBarang: user.nama,
    nipPengurusBarang: user.nip,
    namaPengembali: sanitizeText(body.namaPengembali, 150) || found.formulir1.identitas.nama,
    waktuPengembalian: nowIso,
  };
  found.returnedAt = nowIso;
  found.status = 'Selesai / Dikembalikan';
  found.updatedAt = nowIso;

  appendImmutableLog(
    found,
    user,
    'Berita Acara Pengembalian (Formulir 4B)',
    `Aset diterima kembali. Insiden: ${body.adaInsiden}${body.adaInsiden === 'Ya' ? ` — ${uraianKejadian}` : ''}.`
  );

  addNotification(
    found.ownerUserId,
    'pemohon',
    found,
    'Pengembalian Aset Dikonfirmasi Selesai',
    `Pengembalian ${found.nomorPermohonan} telah dicatat pada Formulir 4B (Insiden: ${body.adaInsiden}).`,
    body.adaInsiden === 'Ya' ? 'critical' : 'info'
  );

  if (body.adaInsiden === 'Ya') {
    const ku = findUserByRole('kasubbag_umpeg');
    const kd = findUserByRole('kepala_dinas');
    if (ku) {
      addNotification(
        ku.id,
        'kasubbag_umpeg',
        found,
        'Laporan Insiden Pengembalian Aset',
        `Tercatat insiden pada pengembalian ${found.nomorPermohonan}: ${uraianKejadian}`,
        'critical'
      );
    }
    if (kd) {
      addNotification(
        kd.id,
        'kepala_dinas',
        found,
        'Laporan Insiden Pengembalian Aset',
        `Tercatat insiden pada pengembalian ${found.nomorPermohonan}: ${uraianKejadian}`,
        'critical'
      );
    }
  }

  res.json({ request: enrichWithSla(found) });
});

// Delete incoming request (Khusus Pengurus Barang & Kasubbag Umum dan Kepegawaian)
app.delete(
  '/api/requests/:id',
  requireAuth,
  requireRole('pengurus_barang', 'kasubbag_umpeg'),
  (req: AuthenticatedRequest, res) => {
    const requestId = sanitizeText(req.params.id, 64);
    const idx = requests.findIndex((r) => r.id === requestId);
    if (idx === -1) {
      res.status(404).json({ error: 'Permohonan tidak ditemukan.' });
      return;
    }

    const [removed] = requests.splice(idx, 1);
    notifications = notifications.filter((n) => n.requestId !== removed.id);

    res.json({
      ok: true,
      deletedId: removed.id,
      nomorPermohonan: removed.nomorPermohonan,
      message: `Permohonan ${removed.nomorPermohonan} berhasil dihapus oleh ${req.user!.roleLabel}.`,
    });
  }
);

// --- Administrator Endpoints ---
app.get('/api/admin/users', requireAuth, requireRole('admin'), (_req, res) => {
  res.json({ users: users.map((u) => toPublicUser(u, !HAS_EXTERNAL_DB)) });
});

app.post('/api/admin/users', requireAuth, requireRole('admin'), (req, res) => {
  const nama = sanitizeText(req.body?.nama, 150);
  const username = sanitizeText(req.body?.username, 60);
  const nip = sanitizeText(req.body?.nip, 50);
  const jabatan = sanitizeText(req.body?.jabatan, 150);
  const bidang = sanitizeText(req.body?.bidang, 200);
  const role = req.body?.role as UserRole;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const validRoles: UserRole[] = ['admin', 'pemohon', 'pengurus_barang', 'kasubbag_umpeg', 'sekretaris', 'kepala_dinas'];
  if (!nama || !username || !bidang || !validRoles.includes(role) || password.length < 6) {
    res.status(400).json({ error: 'Lengkapi nama, username, bidang, peran, dan kata sandi minimal 6 karakter.' });
    return;
  }
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    res.status(409).json({ error: 'Username sudah terdaftar.' });
    return;
  }

  const roleLabels: Record<UserRole, string> = {
    admin: 'Administrator',
    pemohon: 'Pemohon Bidang',
    pengurus_barang: 'Pengurus Barang',
    kasubbag_umpeg: 'Kasubbag Umum & Kepegawaian',
    sekretaris: 'Sekretaris',
    kepala_dinas: 'Kepala Dinas',
  };

  const created = createSeedUser(
    `u_${crypto.randomUUID().slice(0, 6)}`,
    username,
    nama,
    nip || '-',
    jabatan || roleLabels[role],
    bidang,
    role,
    roleLabels[role],
    password
  );
  users.push(created);
  res.status(201).json({ user: toPublicUser(created, !HAS_EXTERNAL_DB) });
});

app.put('/api/admin/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const target = users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  if (typeof req.body?.nama === 'string' && req.body.nama.trim()) target.nama = sanitizeText(req.body.nama, 150);
  if (typeof req.body?.nip === 'string') target.nip = sanitizeText(req.body.nip, 50);
  if (typeof req.body?.jabatan === 'string') target.jabatan = sanitizeText(req.body.jabatan, 150);
  if (typeof req.body?.bidang === 'string' && req.body.bidang.trim()) target.bidang = sanitizeText(req.body.bidang, 200);
  if (typeof req.body?.active === 'boolean') target.active = req.body.active;

  const validRoles: UserRole[] = ['admin', 'pemohon', 'pengurus_barang', 'kasubbag_umpeg', 'sekretaris', 'kepala_dinas'];
  if (req.body?.role && validRoles.includes(req.body.role)) {
    const roleLabels: Record<UserRole, string> = {
      admin: 'Administrator',
      pemohon: 'Pemohon Bidang',
      pengurus_barang: 'Pengurus Barang',
      kasubbag_umpeg: 'Kasubbag Umum & Kepegawaian',
      sekretaris: 'Sekretaris',
      kepala_dinas: 'Kepala Dinas',
    };
    target.role = req.body.role;
    target.roleLabel = roleLabels[target.role];
  }

  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6) {
    const { hash, salt } = hashPassword(req.body.newPassword);
    target.passwordHash = hash;
    target.passwordSalt = salt;
    target.demoPasswordPlain = req.body.newPassword;
  }

  res.json({ user: toPublicUser(target, !HAS_EXTERNAL_DB) });
});

app.post('/api/admin/assets', requireAuth, requireRole('admin'), (req, res) => {
  const nama = sanitizeText(req.body?.nama, 200);
  const spesifikasi = sanitizeText(req.body?.spesifikasi, 300);
  const nibar = sanitizeText(req.body?.nibar, 80);
  const jumlahTotal = Math.max(1, Number(req.body?.jumlahTotal || 1));
  const kondisiDefault = req.body?.kondisiDefault === 'Kurang Baik' ? 'Kurang Baik' : 'Baik';
  const kategori = sanitizeText(req.body?.kategori, 100) || 'Fasilitas Kantor';
  const lokasiPenyimpanan = sanitizeText(req.body?.lokasiPenyimpanan, 200) || 'Gudang Umpeg';

  if (!nama || !nibar) {
    res.status(400).json({ error: 'Nama aset dan NIBAR e-BMD wajib diisi.' });
    return;
  }

  const created: AssetItem = {
    id: `ast_${crypto.randomUUID().slice(0, 6)}`,
    nama,
    spesifikasi,
    nibar,
    jumlahTotal,
    kondisiDefault,
    kategori,
    lokasiPenyimpanan,
    tersedia: req.body?.tersedia !== false,
  };
  assets.push(created);
  res.status(201).json({ asset: created });
});

app.put('/api/admin/assets/:id', requireAuth, requireRole('admin'), (req, res) => {
  const target = assets.find((a) => a.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Aset tidak ditemukan.' });
    return;
  }
  if (typeof req.body?.nama === 'string' && req.body.nama.trim()) target.nama = sanitizeText(req.body.nama, 200);
  if (typeof req.body?.spesifikasi === 'string') target.spesifikasi = sanitizeText(req.body.spesifikasi, 300);
  if (typeof req.body?.nibar === 'string' && req.body.nibar.trim()) target.nibar = sanitizeText(req.body.nibar, 80);
  if (typeof req.body?.jumlahTotal === 'number') target.jumlahTotal = Math.max(1, req.body.jumlahTotal);
  if (req.body?.kondisiDefault === 'Baik' || req.body?.kondisiDefault === 'Kurang Baik') {
    target.kondisiDefault = req.body.kondisiDefault;
  }
  if (typeof req.body?.kategori === 'string') target.kategori = sanitizeText(req.body.kategori, 100);
  if (typeof req.body?.lokasiPenyimpanan === 'string') target.lokasiPenyimpanan = sanitizeText(req.body.lokasiPenyimpanan, 200);
  if (typeof req.body?.tersedia === 'boolean') target.tersedia = req.body.tersedia;

  res.json({ asset: target });
});

app.post('/api/admin/reset-demo', requireAuth, requireRole('admin'), (_req, res) => {
  seedDemoData();
  res.json({ ok: true, message: 'Data demo berhasil diatur ulang ke kondisi awal.' });
});

// --- Vite / Static Frontend Serving ---
async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIPAS DISPERSIP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SIPAS DISPERSIP server:', err);
  process.exit(1);
});
