import * as XLSX from 'xlsx';
import {
  ASSET_BORROW_SCOPE_LABELS,
  normalizeAssetBorrowScope,
} from '../constants/officialData';
import type {
  AssetBorrowScope,
  AssetExcelColumnMapping,
  AssetExcelSchemaConfig,
  AssetItem,
} from '../types';

export interface ExcelSheetInspection {
  sheetName: string;
  totalRows: number;
  detectedHeaderRowIndex: number; // 1-based
  matrix: string[][];
}

export interface InspectedExcelWorkbook {
  fileName: string;
  sheets: ExcelSheetInspection[];
  defaultSheetName: string;
}

export interface ParsedAssetExcelRow {
  rowNumber: number;
  data: Omit<AssetItem, 'id'>;
  rawRecord: Record<string, string>;
}

export interface ParsedAssetExcelResult {
  sheetName: string;
  headerRowIndex: number;
  columns: string[];
  mapping: AssetExcelColumnMapping;
  validRows: ParsedAssetExcelRow[];
  errors: Array<{ rowNumber: number; message: string }>;
}

const HEADER_KEYWORD_GROUPS: Array<{ field: keyof AssetExcelColumnMapping; aliases: string[] }> = [
  {
    field: 'nama',
    aliases: [
      'namaaset',
      'namabarang',
      'namadanjenisbarang',
      'namajenisbarang',
      'jenisbarang',
      'uraianbarang',
      'namafasilitas',
      'uraianaset',
      'uraian',
      'nama',
      'barang',
      'aset',
    ],
  },
  {
    field: 'spesifikasi',
    aliases: [
      'spesifikasiringkas',
      'spesifikasi',
      'merktipe',
      'merktype',
      'merk',
      'tipe',
      'type',
      'model',
      'ukuran',
      'bahan',
      'deskripsi',
      'nopolisi',
      'nopol',
      'keterangan',
    ],
  },
  {
    field: 'nibar',
    aliases: [
      'nibarebmd',
      'nibar',
      'kodebarang',
      'kodeaset',
      'kodebmd',
      'noregister',
      'register',
      'noreg',
      'idbarang',
      'idaset',
      'kode',
    ],
  },
  {
    field: 'jumlahTotal',
    aliases: [
      'jumlahunit',
      'jumlahtotal',
      'jumlahbarang',
      'jumlah',
      'stok',
      'qty',
      'kuantitas',
      'volume',
      'vol',
      'jml',
      'total',
      'unit',
    ],
  },
  {
    field: 'kondisiDefault',
    aliases: ['kondisidefault', 'kondisi', 'keadaanbarang', 'keadaan', 'statuskondisi'],
  },
  {
    field: 'kategori',
    aliases: [
      'kategori',
      'jenisfasilitas',
      'kelompokbarang',
      'kelompok',
      'golongan',
      'subkelompok',
      'bidangbarang',
      'klasifikasi',
      'jenis',
    ],
  },
  {
    field: 'lokasiPenyimpanan',
    aliases: [
      'lokasipenyimpanan',
      'lokasi',
      'ruangan',
      'ruang',
      'tempat',
      'gedung',
      'gudang',
      'unitpemakai',
      'penempatan',
      'letak',
      'bidang',
    ],
  },
  {
    field: 'aksesPeminjaman',
    aliases: [
      'aksespeminjaman',
      'akses',
      'peruntukan',
      'diizinkanuntuk',
      'jalurpeminjaman',
      'peminjam',
      'scope',
    ],
  },
  {
    field: 'tersedia',
    aliases: ['tersedia', 'ketersediaan', 'bisadipinjam', 'statusaktif', 'aktif', 'status'],
  },
];

const ALL_HEADER_HINTS = new Set(
  HEADER_KEYWORD_GROUPS.flatMap((g) => g.aliases).concat(['no', 'nomor', 'tahun', 'harga', 'nilai', 'satuan', 'asalusul'])
);

export function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function isColumnIndexMarkerRow(row: string[]): boolean {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length < 3) return false;
  let seqMatches = 0;
  for (let i = 0; i < nonEmpty.length; i++) {
    if (/^\(?\d{1,2}\)?$/.test(nonEmpty[i])) {
      seqMatches++;
    }
  }
  return seqMatches >= Math.max(3, Math.floor(nonEmpty.length * 0.7));
}

function scoreHeaderCandidateRow(row: string[]): number {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length < 2) return -100;
  if (isColumnIndexMarkerRow(row)) return -50;

  let keywordScore = 0;
  let textCellCount = 0;

  for (const cell of nonEmpty) {
    const norm = normalizeHeaderKey(cell);
    if (!norm) continue;
    if (/^\d+$/.test(norm)) continue;
    textCellCount++;
    if (ALL_HEADER_HINTS.has(norm)) {
      keywordScore += 12;
    } else {
      for (const hint of ALL_HEADER_HINTS) {
        if (hint.length >= 4 && norm.includes(hint)) {
          keywordScore += 6;
          break;
        }
      }
    }
  }

  return keywordScore + textCellCount * 2;
}

export function detectHeaderRowIndex(matrix: string[][]): number {
  const scanLimit = Math.min(matrix.length, 25);
  let bestIndex = 0;
  let bestScore = -999;

  for (let i = 0; i < scanLimit; i++) {
    const score = scoreHeaderCandidateRow(matrix[i] || []);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex + 1; // 1-based row number
}

export function extractColumnsFromRow(matrix: string[][], headerRowIndex: number): string[] {
  const row = matrix[headerRowIndex - 1] || [];
  const used = new Map<string, number>();
  const cols: string[] = [];

  for (let c = 0; c < row.length; c++) {
    const raw = (row[c] || '').replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const base = raw.slice(0, 90);
    const count = used.get(base.toLowerCase()) || 0;
    used.set(base.toLowerCase(), count + 1);
    const uniqueName = count === 0 ? base : `${base} (${count + 1})`;
    cols.push(uniqueName);
  }

  return cols.slice(0, 30);
}

function getColumnIndexesForHeaderRow(matrix: string[][], headerRowIndex: number): Array<{ colIdx: number; header: string }> {
  const row = matrix[headerRowIndex - 1] || [];
  const used = new Map<string, number>();
  const result: Array<{ colIdx: number; header: string }> = [];

  for (let c = 0; c < row.length; c++) {
    const raw = (row[c] || '').replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const base = raw.slice(0, 90);
    const count = used.get(base.toLowerCase()) || 0;
    used.set(base.toLowerCase(), count + 1);
    const uniqueName = count === 0 ? base : `${base} (${count + 1})`;
    result.push({ colIdx: c, header: uniqueName });
    if (result.length >= 30) break;
  }

  return result;
}

export function suggestColumnMapping(headers: string[]): AssetExcelColumnMapping {
  const mapping: AssetExcelColumnMapping = {
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: '',
    kondisiDefault: '',
    kategori: '',
    lokasiPenyimpanan: '',
    aksesPeminjaman: '',
    tersedia: '',
  };

  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeaderKey(h) }));
  const taken = new Set<string>();

  for (const group of HEADER_KEYWORD_GROUPS) {
    let bestHeader = '';
    // Exact alias pass first
    for (const alias of group.aliases) {
      const exact = normalizedHeaders.find((h) => !taken.has(h.raw) && h.norm === alias);
      if (exact) {
        bestHeader = exact.raw;
        break;
      }
    }
    // Partial contains pass second
    if (!bestHeader) {
      for (const alias of group.aliases) {
        if (alias.length < 4) continue;
        const partial = normalizedHeaders.find((h) => !taken.has(h.raw) && h.norm.includes(alias));
        if (partial) {
          bestHeader = partial.raw;
          break;
        }
      }
    }
    if (bestHeader) {
      mapping[group.field] = bestHeader;
      taken.add(bestHeader);
    }
  }

  // Fallback if nama wasn't matched: pick the first non-numbering column
  if (!mapping.nama && headers.length > 0) {
    const firstNonNo = headers.find((h) => {
      const n = normalizeHeaderKey(h);
      return n !== 'no' && n !== 'nomor' && n !== 'num';
    });
    mapping.nama = firstNonNo || headers[0];
  }

  return mapping;
}

function parseCondition(raw: string): 'Baik' | 'Kurang Baik' {
  const lower = raw.trim().toLowerCase();
  if (
    lower.includes('kurang') ||
    lower.includes('rusak') ||
    lower === 'kb' ||
    lower === 'rr' ||
    lower === 'rb'
  ) {
    return 'Kurang Baik';
  }
  return 'Baik';
}

function parseAvailability(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'tidak' ||
    lower === 'no' ||
    lower === 'false' ||
    lower === '0' ||
    lower.includes('nonaktif') ||
    lower.includes('perbaikan') ||
    lower.includes('rusak') ||
    lower.includes('dipinjamkan: tidak')
  ) {
    return false;
  }
  return true;
}

function parseQuantity(raw: string): number {
  if (!raw) return 1;
  // Handle "10 unit", "1,00", "25.00"
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '')
    .replace(/,\d{1,2}$/, '')
    .replace(/[^\d]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(100000, Math.round(n));
}

export async function inspectAssetExcelWorkbook(file: File): Promise<InspectedExcelWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  if (workbook.SheetNames.length === 0) {
    throw new Error('File Excel tidak memiliki lembar kerja (worksheet).');
  }

  const sheets: ExcelSheetInspection[] = [];
  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) continue;
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: false,
    });
    const matrix = rawMatrix.map((row) =>
      Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell).trim())) : []
    );
    // Trim trailing completely blank rows
    while (matrix.length > 0 && matrix[matrix.length - 1].every((c) => !c)) {
      matrix.pop();
    }
    if (matrix.length === 0) continue;

    sheets.push({
      sheetName: name,
      totalRows: matrix.length,
      detectedHeaderRowIndex: detectHeaderRowIndex(matrix),
      matrix,
    });
  }

  if (sheets.length === 0) {
    throw new Error('Seluruh lembar kerja di file Excel kosong.');
  }

  const preferred =
    sheets.find((s) => !s.sheetName.toLowerCase().includes('panduan') && s.totalRows >= 2) ||
    sheets[0];

  return {
    fileName: file.name,
    sheets,
    defaultSheetName: preferred.sheetName,
  };
}

export function buildAssetsFromSheetInspection(
  sheet: ExcelSheetInspection,
  headerRowIndex: number,
  customMapping?: AssetExcelColumnMapping
): ParsedAssetExcelResult {
  const safeHeaderRow = Math.max(1, Math.min(sheet.totalRows, headerRowIndex));
  const colDefs = getColumnIndexesForHeaderRow(sheet.matrix, safeHeaderRow);
  const columns = colDefs.map((c) => c.header);
  const mapping = customMapping || suggestColumnMapping(columns);

  if (columns.length === 0) {
    return {
      sheetName: sheet.sheetName,
      headerRowIndex: safeHeaderRow,
      columns: [],
      mapping,
      validRows: [],
      errors: [{ rowNumber: safeHeaderRow, message: 'Baris header yang dipilih tidak memiliki nama kolom.' }],
    };
  }

  const validRows: ParsedAssetExcelRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  for (let rIdx = safeHeaderRow; rIdx < sheet.matrix.length; rIdx++) {
    const row = sheet.matrix[rIdx] || [];
    const rowNumber = rIdx + 1;

    // Skip KIB / e-BMD column numbering line directly under header (e.g. "1 | 2 | 3 | 4")
    if (rIdx === safeHeaderRow && isColumnIndexMarkerRow(row)) {
      continue;
    }

    const rawRecord: Record<string, string> = {};
    let hasAnyValue = false;
    for (const def of colDefs) {
      const val = (row[def.colIdx] || '').trim();
      if (val) hasAnyValue = true;
      rawRecord[def.header] = val.slice(0, 300);
    }

    if (!hasAnyValue) continue;

    // Skip obvious total/footer summary rows
    const firstNonEmpty = Object.values(rawRecord).find(Boolean)?.toLowerCase() || '';
    if (firstNonEmpty === 'jumlah' || firstNonEmpty === 'total' || firstNonEmpty.startsWith('jumlah seluruh')) {
      continue;
    }

    const getVal = (headerName: string) => (headerName ? (rawRecord[headerName] || '').trim() : '');

    const nama = getVal(mapping.nama);
    if (nama.length < 2) {
      errors.push({
        rowNumber,
        message: `Kolom "${mapping.nama || 'Nama Aset'}" kosong atau kurang dari 2 karakter.`,
      });
      continue;
    }

    const spesifikasiDirect = getVal(mapping.spesifikasi);
    const spesifikasiFallbackParts = !spesifikasiDirect
      ? columns
          .filter((h) => {
            const n = normalizeHeaderKey(h);
            return h !== mapping.nama && (n.includes('merk') || n.includes('tipe') || n.includes('type') || n.includes('ukuran') || n.includes('keterangan'));
          })
          .map((h) => rawRecord[h])
          .filter(Boolean)
      : [];
    const spesifikasi = (spesifikasiDirect || spesifikasiFallbackParts.join(' / ')).slice(0, 300);

    let nibar = getVal(mapping.nibar);
    if (!nibar) nibar = '-';

    const jumlahTotal = parseQuantity(getVal(mapping.jumlahTotal));
    const kondisiDefault = parseCondition(getVal(mapping.kondisiDefault));
    const kategori = (getVal(mapping.kategori) || sheet.sheetName || 'Aset BMD').slice(0, 100);
    const lokasiPenyimpanan = (getVal(mapping.lokasiPenyimpanan) || 'Gedung Depo Arsip').slice(0, 200);
    const aksesPeminjaman = normalizeAssetBorrowScope(getVal(mapping.aksesPeminjaman));
    const tersedia = parseAvailability(getVal(mapping.tersedia));

    // Store all non-empty columns in customFields so original Excel format is preserved intact
    const customFields: Record<string, string> = {};
    for (const col of columns) {
      if (rawRecord[col]) {
        customFields[col] = rawRecord[col];
      }
    }

    const data: Omit<AssetItem, 'id'> = {
      nama: nama.slice(0, 200),
      spesifikasi,
      nibar: nibar.slice(0, 80),
      jumlahTotal,
      kondisiDefault,
      kategori,
      lokasiPenyimpanan,
      tersedia,
      aksesPeminjaman,
      customFields,
    };

    validRows.push({ rowNumber, data, rawRecord });
  }

  return {
    sheetName: sheet.sheetName,
    headerRowIndex: safeHeaderRow,
    columns,
    mapping,
    validRows,
    errors,
  };
}

export function downloadAssetExcelTemplate(): void {
  const sampleRows = [
    {
      'Nama Aset': 'Kendaraan Dinas Operasional Roda 4',
      Spesifikasi: 'MPV Operasional lengkap STNK & kunci',
      'NIBAR e-BMD': '1.3.2.02.01.02.001.001',
      'Jumlah Unit': 1,
      Kondisi: 'Baik',
      Kategori: 'Kendaraan dinas',
      'Lokasi Penyimpanan': 'Garasi Depo Arsip',
      'Akses Peminjaman': 'Internal Instansi',
      Tersedia: 'Ya',
    },
    {
      'Nama Aset': 'Aula Utama Depo Arsip Lantai 2',
      Spesifikasi: 'Kapasitas 80 kursi, AC sentral & proyektor',
      'NIBAR e-BMD': '1.3.3.01.01.01.001.001',
      'Jumlah Unit': 1,
      Kondisi: 'Baik',
      Kategori: 'Ruang rapat',
      'Lokasi Penyimpanan': 'Gedung Depo Arsip Lt. 2',
      'Akses Peminjaman': 'Internal & Luar Instansi',
      Tersedia: 'Ya',
    },
    {
      'Nama Aset': 'Lapangan / Ruang Baca Taman Kamboja',
      Spesifikasi: 'Area kegiatan literasi masyarakat & komunitas',
      'NIBAR e-BMD': '1.3.3.01.01.05.002.001',
      'Jumlah Unit': 1,
      Kondisi: 'Baik',
      Kategori: 'Fasilitas lainnya',
      'Lokasi Penyimpanan': 'Perpustakaan Taman Kamboja',
      'Akses Peminjaman': 'Luar Instansi',
      Tersedia: 'Ya',
    },
  ];

  const guideRows = [
    { Kolom: 'Nama Aset', Wajib: 'Ya', Keterangan: 'Nama aset atau fasilitas BMD (2-200 karakter).' },
    { Kolom: 'Spesifikasi', Wajib: 'Opsional', Keterangan: 'Merk, tipe, kapasitas, atau kelengkapan barang.' },
    { Kolom: 'NIBAR e-BMD', Wajib: 'Opsional', Keterangan: 'Kode NIBAR/Kode Barang (isi "-" jika tidak ada).' },
    { Kolom: 'Jumlah Unit', Wajib: 'Opsional', Keterangan: 'Angka stok barang (default: 1).' },
    { Kolom: 'Kondisi', Wajib: 'Opsional', Keterangan: 'Isi "Baik" atau "Kurang Baik" (default: Baik).' },
    { Kolom: 'Kategori', Wajib: 'Opsional', Keterangan: 'Jenis/kelompok aset sesuai file Excel Anda.' },
    { Kolom: 'Lokasi Penyimpanan', Wajib: 'Opsional', Keterangan: 'Lokasi gedung/gudang/ruangan penyimpanan aset.' },
    {
      Kolom: 'Akses Peminjaman',
      Wajib: 'Opsional',
      Keterangan: 'Isi: "Internal Instansi", "Luar Instansi", atau "Internal & Luar Instansi".',
    },
    { Kolom: 'Tersedia', Wajib: 'Opsional', Keterangan: 'Isi "Ya" atau "Tidak" (default: Ya).' },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  wsData['!cols'] = [
    { wch: 36 },
    { wch: 38 },
    { wch: 24 },
    { wch: 13 },
    { wch: 14 },
    { wch: 24 },
    { wch: 28 },
    { wch: 26 },
    { wch: 12 },
  ];
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 68 }];

  XLSX.utils.book_append_sheet(wb, wsData, 'Data Aset BMD');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan Pengisian');
  XLSX.writeFile(wb, 'template-upload-aset-sipas-dispersip.xlsx');
}

export function exportAssetsToExcel(
  assets: AssetItem[],
  excelSchema?: AssetExcelSchemaConfig | null
): void {
  if (excelSchema && excelSchema.columns.length > 0) {
    const cols = [...excelSchema.columns];
    const hasScopeCol =
      Boolean(excelSchema.mapping.aksesPeminjaman) ||
      cols.some((c) => normalizeHeaderKey(c).includes('akses'));
    const hasAvailCol =
      Boolean(excelSchema.mapping.tersedia) ||
      cols.some((c) => normalizeHeaderKey(c).includes('tersedia'));

    if (!hasScopeCol) cols.push('Akses Peminjaman');
    if (!hasAvailCol) cols.push('Tersedia');

    const rows = assets.map((a) => {
      const scope: AssetBorrowScope = normalizeAssetBorrowScope(a.aksesPeminjaman);
      const out: Record<string, string | number> = {};
      for (const col of cols) {
        if (col === excelSchema.mapping.nama) {
          out[col] = a.nama;
        } else if (col === excelSchema.mapping.spesifikasi) {
          out[col] = a.spesifikasi;
        } else if (col === excelSchema.mapping.nibar) {
          out[col] = a.nibar;
        } else if (col === excelSchema.mapping.jumlahTotal) {
          out[col] = a.jumlahTotal;
        } else if (col === excelSchema.mapping.kondisiDefault) {
          out[col] = a.kondisiDefault;
        } else if (col === excelSchema.mapping.kategori) {
          out[col] = a.kategori;
        } else if (col === excelSchema.mapping.lokasiPenyimpanan) {
          out[col] = a.lokasiPenyimpanan;
        } else if (col === excelSchema.mapping.aksesPeminjaman || col === 'Akses Peminjaman') {
          out[col] = ASSET_BORROW_SCOPE_LABELS[scope];
        } else if (col === excelSchema.mapping.tersedia || col === 'Tersedia') {
          out[col] = a.tersedia ? 'Ya' : 'Tidak';
        } else {
          out[col] = a.customFields?.[col] ?? '';
        }
      }
      return out;
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = cols.map((c) => ({ wch: Math.max(14, Math.min(36, c.length + 6)) }));
    XLSX.utils.book_append_sheet(wb, ws, excelSchema.sheetName.slice(0, 31) || 'Data Aset BMD');
    XLSX.writeFile(wb, 'daftar-aset-sipas-dispersip.xlsx');
    return;
  }

  const rows = assets.map((a) => {
    const scope: AssetBorrowScope = normalizeAssetBorrowScope(a.aksesPeminjaman);
    return {
      'Nama Aset': a.nama,
      Spesifikasi: a.spesifikasi,
      'NIBAR e-BMD': a.nibar,
      'Jumlah Unit': a.jumlahTotal,
      Kondisi: a.kondisiDefault,
      Kategori: a.kategori,
      'Lokasi Penyimpanan': a.lokasiPenyimpanan,
      'Akses Peminjaman': ASSET_BORROW_SCOPE_LABELS[scope],
      Tersedia: a.tersedia ? 'Ya' : 'Tidak',
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 36 },
    { wch: 38 },
    { wch: 24 },
    { wch: 13 },
    { wch: 14 },
    { wch: 24 },
    { wch: 28 },
    { wch: 26 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Data Aset BMD');
  XLSX.writeFile(wb, 'daftar-aset-sipas-dispersip.xlsx');
}
