import type {
  AssetItem,
  Formulir3Data,
  LoanRequest,
  PublicServiceReminder,
  RequestStatus,
  SlaMetrics,
} from '../types';

export function toRomanMonth(month1Based: number): string {
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  return romans[Math.max(0, Math.min(11, month1Based - 1))] || 'XII';
}

export function calculateBusinessHours(startIso: string, endIso: string): number {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0;
  }
  let totalMinutes = 0;
  const cursor = new Date(start.getTime());
  const maxEnd = Math.min(end.getTime(), start.getTime() + 1000 * 60 * 60 * 24 * 45);
  while (cursor.getTime() < maxEnd) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const hour = cursor.getHours();
      if (hour >= 8 && hour < 16) {
        totalMinutes += 15;
      }
    }
    cursor.setTime(cursor.getTime() + 15 * 60 * 1000);
  }
  const rawHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  const workingHours = totalMinutes / 60;
  if (workingHours === 0 && rawHours > 24) {
    return Number((rawHours / 3).toFixed(1));
  }
  return Number(workingHours.toFixed(1));
}

export function computeSlaMetrics(req: LoanRequest): SlaMetrics {
  const nowIso = new Date().toISOString();
  const isTerminalBeforeHandover = req.status === 'Ditolak' || req.status === 'Tidak Dapat Diproses';
  const endForSla = req.handoverAt || (isTerminalBeforeHandover ? req.updatedAt : nowIso);
  const workingHours = calculateBusinessHours(req.createdAt, endForSla);
  const rawElapsedHours = Math.max(0, (new Date(endForSla).getTime() - new Date(req.createdAt).getTime()) / 3600000);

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

export function enrichWithSla(req: LoanRequest): LoanRequest {
  return {
    ...req,
    sla: computeSlaMetrics(req),
  };
}

export async function computeCanonicalTteHash(
  req: LoanRequest,
  f3: Formulir3Data,
  kodeVerifikasi: string,
  waktuPengesahan: string
): Promise<string> {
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
  const encoded = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function checkScheduleConflictFromLists(
  assets: AssetItem[],
  requests: LoanRequest[],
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
    return {
      conflict: true,
      message: 'Rentang waktu selesai harus lebih besar dari waktu mulai.',
      conflictingNumbers: [],
    };
  }

  const asset = assetId
    ? assets.find((a) => a.id === assetId)
    : assets.find((a) => a.nama.toLowerCase() === namaBarang.toLowerCase());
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

export function getTargetAccountForStatus(req: LoanRequest): {
  id: string;
  roleLabel: string;
  tahap: string;
  ringkasan: string;
} {
  switch (req.status) {
    case 'Diajukan':
      return {
        id: 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 2A — Verifikasi 7 Unsur',
        ringkasan: 'Menunggu pemeriksaan fisik, jadwal, dan verifikasi kelayakan oleh Pengurus Barang.',
      };
    case 'Dikembalikan untuk Dilengkapi':
      return {
        id: req.ownerUserId,
        roleLabel: req.ownerBidang,
        tahap: 'Perbaikan Formulir 1',
        ringkasan: 'Berkas dikembalikan untuk dilengkapi oleh bidang pemohon.',
      };
    case 'Terverifikasi (Menunggu Persetujuan Kasubbag)':
      return {
        id: 'u_kasubbag',
        roleLabel: 'Kasubbag Umum & Kepegawaian (HJ. NINA DELWINA, S.I.KOM)',
        tahap: 'Formulir 2B — Persetujuan Pimpinan Unit',
        ringkasan: 'Menunggu keputusan persetujuan dan penetapan syarat khusus.',
      };
    case 'Disetujui (Proses Paraf & Pengesahan Surat Izin)': {
      const f3 = req.formulir3;
      if (!f3?.parafPengurusBarang) {
        return {
          id: 'u_pb',
          roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
          tahap: 'Formulir 3 — Paraf Tahap 1',
          ringkasan: 'Menunggu paraf Pengurus Barang pada draf Surat Izin.',
        };
      }
      if (!f3?.parafKasubbagUmpeg) {
        return {
          id: 'u_kasubbag',
          roleLabel: 'Kasubbag Umum & Kepegawaian (HJ. NINA DELWINA, S.I.KOM)',
          tahap: 'Formulir 3 — Paraf Tahap 2',
          ringkasan: 'Menunggu paraf Kasubbag Umum dan Kepegawaian.',
        };
      }
      if (!f3?.parafSekretaris) {
        return {
          id: 'u_sekretaris',
          roleLabel: 'Sekretaris Dinas (Dra. Hj. Norhayati, M.AP)',
          tahap: 'Formulir 3 — Paraf Tahap 3',
          ringkasan: 'Menunggu paraf tahap 3 dari Sekretaris sebelum pengesahan Kepala Dinas.',
        };
      }
      return {
        id: 'u_kadis',
        roleLabel: 'Kepala Dinas (WINDIASTI KARTIKA, ST.,MT)',
        tahap: 'Formulir 3 — Pengesahan TTE / Layar',
        ringkasan: 'Menunggu pengesahan akhir Kepala Dinas dan penerbitan Surat Izin.',
      };
    }
    case 'Surat Izin Terbit (Siap Serah Terima)':
      return {
        id: 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 4A — Serah Terima Aset',
        ringkasan: 'Surat Izin telah terbit. Siap serah terima dengan foto kondisi awal dan tanda tangan kedua pihak.',
      };
    case 'Sedang Dipinjam':
    case 'Menunggu Konfirmasi Pengembalian':
      return {
        id: 'u_pb',
        roleLabel: 'Pengurus Barang (Hj. AMINAH, SE)',
        tahap: 'Formulir 4B — Penerimaan Kembali',
        ringkasan:
          req.status === 'Menunggu Konfirmasi Pengembalian'
            ? 'Pemohon telah menandai pengembalian. Menunggu pemeriksaan akhir Pengurus Barang.'
            : 'Fasilitas sedang digunakan. Pantau batas waktu pengembalian.',
      };
    default:
      return {
        id: req.ownerUserId,
        roleLabel: req.ownerBidang,
        tahap: req.status,
        ringkasan: 'Proses selesai.',
      };
  }
}

export function buildReminderFromRequest(req: LoanRequest): PublicServiceReminder {
  const sla = computeSlaMetrics(req);
  const target = getTargetAccountForStatus(req);
  return {
    requestId: req.id,
    nomorPermohonan: req.nomorPermohonan,
    namaAset: req.formulir1.barang.namaSpesifikasiBarang,
    bidangPemohon: req.ownerBidang,
    status: req.status,
    tahapSaatIni: target.tahap,
    targetAccountId: target.id,
    targetRoleLabel: target.roleLabel,
    durasiLabel: sla.durasiLabel,
    melewati1HariKerja: sla.melewati1HariKerja,
    terlambatPengembalian: sla.terlambatPengembalian,
    ringkasanTindakLanjut: target.ringkasan,
    createdAt: req.createdAt,
    waktuMulai: req.formulir1.barang.waktuMulai,
    waktuSelesai: req.formulir1.barang.waktuSelesai,
  };
}

export function buildPublicSummaryPayload(allRequests: LoanRequest[]) {
  const enriched = allRequests.map(enrichWithSla);
  const terminal: RequestStatus[] = ['Ditolak', 'Tidak Dapat Diproses', 'Selesai / Dikembalikan'];
  const active = enriched.filter((r) => !terminal.includes(r.status));
  const antrean = active.filter((r) => r.status !== 'Sedang Dipinjam').length;
  const melewati = active.filter((r) => r.sla?.melewati1HariKerja && !r.handoverAt).length;
  const terlambat = active.filter((r) => r.sla?.terlambatPengembalian).length;
  const suratTerbit = enriched.filter((r) => Boolean(r.formulir3?.pengesahanKepalaDinas)).length;

  return {
    standarLayananLabel: 'Maks. 1 Hari Kerja',
    antreanTindakLanjut: antrean,
    melewati1HariKerja: melewati,
    keterlambatanPengembalian: terlambat,
    totalPermohonanAktif: active.length,
    suratIzinTerbit: suratTerbit,
    pengingatAktif: active.slice(0, 30).map(buildReminderFromRequest),
  };
}
