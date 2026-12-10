import React, { useEffect, useState } from 'react';
import { PackagePlus, Printer, RefreshCw, Shield, UserPlus } from 'lucide-react';
import { formatTanggalSingkat } from '../constants/officialData';
import type { AssetItem, AuthUser, LoanRequest, PublicUserOption, UserRole } from '../types';
import { apiFetch } from '../utils/api';
import { OfficialKopSurat } from './OfficialCrest';

interface ReportsViewProps {
  requests: LoanRequest[];
  onSelectRequest: (req: LoanRequest) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ requests, onSelectRequest }) => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [bidangFilter, setBidangFilter] = useState('ALL');

  const bidangOptions = Array.from(new Set(requests.map((r) => r.ownerBidang)));

  const filtered = requests.filter((r) => {
    const createdMs = new Date(r.createdAt).getTime();
    if (startDate) {
      const sMs = new Date(`${startDate}T00:00:00`).getTime();
      if (createdMs < sMs) return false;
    }
    if (endDate) {
      const eMs = new Date(`${endDate}T23:59:59`).getTime();
      if (createdMs > eMs) return false;
    }
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    if (bidangFilter !== 'ALL' && r.ownerBidang !== bidangFilter) return false;
    return true;
  });

  const totalCount = filtered.length;
  const slaPatuh = filtered.filter((r) => r.sla && !r.sla.melewati1HariKerja && r.handoverAt).length;
  const slaLewat = filtered.filter((r) => r.sla?.melewati1HariKerja).length;
  const terlambatKembali = filtered.filter((r) => r.sla?.terlambatPengembalian).length;
  const adaInsiden = filtered.filter((r) => r.formulir4B?.adaInsiden === 'Ya').length;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-6 print-surface">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A]">Rekap Laporan Peminjaman Aset Per Periode</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pantau kepatuhan indikator layanan 1 hari kerja, keterlambatan pengembalian, dan catatan insiden.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded-md cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Cetak PDF Rekap Laporan</span>
        </button>
      </div>

      {/* Filters */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-md p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Bidang</label>
          <select
            value={bidangFilter}
            onChange={(e) => setBidangFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Bidang</option>
            {bidangOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Status Permohonan</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
          >
            <option value="ALL">Semua Status</option>
            <option value="Diajukan">Diajukan</option>
            <option value="Dikembalikan untuk Dilengkapi">Dikembalikan untuk Dilengkapi</option>
            <option value="Terverifikasi (Menunggu Persetujuan Kasubbag)">Menunggu Persetujuan Kasubbag</option>
            <option value="Disetujui (Proses Paraf & Pengesahan Surat Izin)">Proses Paraf &amp; Pengesahan</option>
            <option value="Surat Izin Terbit (Siap Serah Terima)">Surat Izin Terbit</option>
            <option value="Sedang Dipinjam">Sedang Dipinjam</option>
            <option value="Menunggu Konfirmasi Pengembalian">Menunggu Konfirmasi Pengembalian</option>
            <option value="Selesai / Dikembalikan">Selesai / Dikembalikan</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
      </div>

      <OfficialKopSurat subtitle="Rekapitulasi Laporan Peminjaman & Pengawasan Aset BMD" />

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Total Permohonan</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{totalCount}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Patuh &le; 1 Hari Kerja</p>
          <p className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{slaPatuh}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Melewati 1 Hari Kerja</p>
          <p className="text-xl font-bold text-amber-700 mt-1 tabular-nums">{slaLewat}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Terlambat Kembali</p>
          <p className="text-xl font-bold text-red-700 mt-1 tabular-nums">{terlambatKembali}</p>
        </div>
        <div className="border border-slate-200 rounded-md p-3">
          <p className="text-slate-500">Insiden Tercatat</p>
          <p className="text-xl font-bold text-red-700 mt-1 tabular-nums">{adaInsiden}</p>
        </div>
      </div>

      {/* Report Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th className="py-2.5 px-3 font-semibold">Nomor</th>
              <th className="py-2.5 px-3 font-semibold">Tanggal Ajuan</th>
              <th className="py-2.5 px-3 font-semibold">Unit Bidang &amp; Pemohon</th>
              <th className="py-2.5 px-3 font-semibold">Aset BMD (NIBAR)</th>
              <th className="py-2.5 px-3 font-semibold">Durasi / SLA</th>
              <th className="py-2.5 px-3 font-semibold">Status &amp; Insiden</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  Tidak ada data permohonan pada periode/filter yang dipilih.
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[#0F294A] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectRequest(r)}
                      className="hover:underline cursor-pointer"
                    >
                      {r.nomorPermohonan}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatTanggalSingkat(r.createdAt)}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{r.ownerBidang}</div>
                    <div className="text-slate-600">{r.formulir1.identitas.nama}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">{r.formulir1.barang.namaSpesifikasiBarang}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {r.formulir1.barang.nibarEbmd} &middot; {r.formulir1.barang.jumlahUnit} unit
                    </div>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums">
                    <div>{r.sla?.durasiLabel}</div>
                    {r.sla?.melewati1HariKerja && (
                      <div className="text-amber-700 font-semibold">Melewati 1 Hari Kerja</div>
                    )}
                    {r.sla?.terlambatPengembalian && (
                      <div className="text-red-700 font-semibold">Terlambat Kembali</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{r.status}</div>
                    {r.formulir4B && (
                      <div className={r.formulir4B.adaInsiden === 'Ya' ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                        Insiden: {r.formulir4B.adaInsiden}
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface AdminPanelViewProps {
  user: AuthUser;
  assets: AssetItem[];
  onAssetsChanged: () => void;
  onDemoReset: () => void;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  user,
  assets,
  onAssetsChanged,
  onDemoReset,
}) => {
  const [adminUsers, setAdminUsers] = useState<PublicUserOption[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // New user form
  const [newUser, setNewUser] = useState({
    username: '',
    nama: '',
    nip: '',
    jabatan: '',
    bidang: 'Sekretariat',
    role: 'pemohon' as UserRole,
    password: '',
  });

  // Password reset inline state
  const [pwDrafts, setPwDrafts] = useState<Record<string, string>>({});

  // New asset form
  const [newAsset, setNewAsset] = useState({
    nama: '',
    spesifikasi: '',
    nibar: '',
    jumlahTotal: 1,
    kondisiDefault: 'Baik' as 'Baik' | 'Kurang Baik',
    kategori: 'Fasilitas Kantor',
    lokasiPenyimpanan: 'Gedung Depo Arsip',
  });

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const data = await apiFetch<{ users: PublicUserOption[] }>('/api/admin/users');
      setAdminUsers(data.users);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memuat daftar akun.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    if (user.role === 'admin') {
      void loadUsers();
    }
  }, [user.role]);

  if (user.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-red-700">
        Akses khusus Administrator.
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({
        username: '',
        nama: '',
        nip: '',
        jabatan: '',
        bidang: 'Sekretariat',
        role: 'pemohon',
        password: '',
      });
      setMsg('Akun pengguna baru berhasil ditambahkan.');
      await loadUsers();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menambah akun.');
    }
  };

  const handleUpdateUserRoleOrPass = async (target: PublicUserOption, updates: Record<string, unknown>) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/admin/users/${target.id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setMsg(`Pengaturan akun "${target.nama}" diperbarui.`);
      setPwDrafts((prev) => ({ ...prev, [target.id]: '' }));
      await loadUsers();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui akun.');
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/admin/assets', {
        method: 'POST',
        body: JSON.stringify(newAsset),
      });
      setNewAsset({
        nama: '',
        spesifikasi: '',
        nibar: '',
        jumlahTotal: 1,
        kondisiDefault: 'Baik',
        kategori: 'Fasilitas Kantor',
        lokasiPenyimpanan: 'Gedung Depo Arsip',
      });
      setMsg('Aset BMD baru berhasil ditambahkan.');
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal menambah aset.');
    }
  };

  const handleToggleAsset = async (asset: AssetItem) => {
    setErr('');
    try {
      await apiFetch(`/api/admin/assets/${asset.id}`, {
        method: 'PUT',
        body: JSON.stringify({ tersedia: !asset.tersedia }),
      });
      onAssetsChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui status aset.');
    }
  };

  const handleResetDemo = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/reset-demo', { method: 'POST' });
      setConfirmReset(false);
      setMsg(res.message);
      onDemoReset();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mereset data demo.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F294A] flex items-center gap-2">
            <Shield className="w-5 h-5" />
            <span>Panel Administrator SIPAS DISPERSIP</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Kelola akun bidang dan pejabat, ubah peran dan kata sandi awal, perbarui daftar aset BMD, atau atur ulang
            data demo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Data Demo</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-1.5 text-xs">
              <span className="font-semibold text-red-900">Konfirmasi reset seluruh data?</span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="px-2.5 py-1 bg-red-700 text-white font-semibold rounded cursor-pointer"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-slate-700 hover:underline cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>

      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">{msg}</div>}
      {err && <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">{err}</div>}

      {/* Kelola Akun, Peran, Kata Sandi Awal */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-bold text-[#0F294A]">Kelola Akun, Peran &amp; Kata Sandi Awal</h3>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold">Nama &amp; Username</th>
                <th className="py-2.5 px-3 font-semibold">Bidang / Unit</th>
                <th className="py-2.5 px-3 font-semibold">Peran</th>
                <th className="py-2.5 px-3 font-semibold">Kata Sandi Baru</th>
                <th className="py-2.5 px-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loadingUsers ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Memuat akun...
                  </td>
                </tr>
              ) : (
                adminUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{u.nama}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {u.username} &middot; NIP {u.nip}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{u.bidang}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={u.role}
                        onChange={(e) => void handleUpdateUserRoleOrPass(u, { role: e.target.value })}
                        className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                      >
                        <option value="pemohon">Pemohon Bidang</option>
                        <option value="pengurus_barang">Pengurus Barang</option>
                        <option value="kasubbag_umpeg">Kasubbag Umum &amp; Kepegawaian</option>
                        <option value="sekretaris">Sekretaris</option>
                        <option value="kepala_dinas">Kepala Dinas</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder={u.demoPasswordHint ? `Saat ini: ${u.demoPasswordHint}` : 'Min. 6 karakter'}
                          value={pwDrafts[u.id] || ''}
                          onChange={(e) => setPwDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          className="w-36 px-2 py-1 text-xs border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if ((pwDrafts[u.id] || '').length >= 6) {
                              void handleUpdateUserRoleOrPass(u, { newPassword: pwDrafts[u.id] });
                            } else {
                              setErr('Kata sandi baru minimal 6 karakter.');
                            }
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-[#0F294A] bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                        >
                          Simpan
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleUpdateUserRoleOrPass(u, { active: !u.active })}
                        className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                          u.active ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Form Tambah Akun */}
        <form onSubmit={handleCreateUser} className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4" />
            <span>Tambah Akun Pengguna Baru</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Username (mis. bidang.baru)"
              value={newUser.username}
              onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              required
              placeholder="Nama Lengkap / Nama Bidang"
              value={newUser.nama}
              onChange={(e) => setNewUser({ ...newUser, nama: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              placeholder="NIP"
              value={newUser.nip}
              onChange={(e) => setNewUser({ ...newUser, nip: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <input
              type="text"
              required
              placeholder="Bidang / Unit Kerja"
              value={newUser.bidang}
              onChange={(e) => setNewUser({ ...newUser, bidang: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            >
              <option value="pemohon">Pemohon Bidang</option>
              <option value="pengurus_barang">Pengurus Barang</option>
              <option value="kasubbag_umpeg">Kasubbag Umum &amp; Kepegawaian</option>
              <option value="sekretaris">Sekretaris</option>
              <option value="kepala_dinas">Kepala Dinas</option>
              <option value="admin">Administrator</option>
            </select>
            <input
              type="text"
              required
              placeholder="Kata Sandi Awal (min. 6)"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded cursor-pointer"
            >
              Tambah Akun
            </button>
          </div>
        </form>
      </div>

      {/* Kelola Daftar Aset BMD */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-bold text-[#0F294A]">Daftar Aset &amp; Fasilitas Kantor BMD ({assets.length} Item)</h3>

        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 font-semibold">Nama &amp; Spesifikasi</th>
                <th className="py-2.5 px-3 font-semibold">NIBAR e-BMD</th>
                <th className="py-2.5 px-3 font-semibold">Stok</th>
                <th className="py-2.5 px-3 font-semibold">Lokasi Simpan</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ketersediaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assets.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{a.nama}</div>
                    <div className="text-slate-500">{a.spesifikasi}</div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{a.nibar}</td>
                  <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{a.jumlahTotal} unit</td>
                  <td className="py-2.5 px-3 text-slate-700">{a.lokasiPenyimpanan}</td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleToggleAsset(a)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                        a.tersedia
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {a.tersedia ? 'Tersedia' : 'Nonaktif / Perbaikan'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleCreateAsset} className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <PackagePlus className="w-4 h-4" />
            <span>Tambah Aset BMD Baru</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              placeholder="Nama Aset / Fasilitas"
              value={newAsset.nama}
              onChange={(e) => setNewAsset({ ...newAsset, nama: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              required
              placeholder="Spesifikasi Ringkas"
              value={newAsset.spesifikasi}
              onChange={(e) => setNewAsset({ ...newAsset, spesifikasi: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <input
              type="text"
              required
              placeholder="NIBAR e-BMD"
              value={newAsset.nibar}
              onChange={(e) => setNewAsset({ ...newAsset, nibar: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <input
              type="number"
              min={1}
              required
              placeholder="Jumlah Total"
              value={newAsset.jumlahTotal}
              onChange={(e) => setNewAsset({ ...newAsset, jumlahTotal: Math.max(1, Number(e.target.value || 1)) })}
              className="px-3 py-2 bg-white border border-slate-300 rounded font-mono"
            />
            <input
              type="text"
              placeholder="Lokasi Penyimpanan"
              value={newAsset.lokasiPenyimpanan}
              onChange={(e) => setNewAsset({ ...newAsset, lokasiPenyimpanan: e.target.value })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            />
            <select
              value={newAsset.kondisiDefault}
              onChange={(e) => setNewAsset({ ...newAsset, kondisiDefault: e.target.value as 'Baik' | 'Kurang Baik' })}
              className="px-3 py-2 bg-white border border-slate-300 rounded"
            >
              <option value="Baik">Kondisi: Baik</option>
              <option value="Kurang Baik">Kondisi: Kurang Baik</option>
            </select>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F294A] hover:bg-[#173a66] rounded cursor-pointer"
            >
              Tambah Aset ke Daftar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
