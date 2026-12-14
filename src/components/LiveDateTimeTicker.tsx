import React, { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';

function formatLiveDateWita(date: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  }).format(date);
}

function formatLiveTimeWita(date: Date): string {
  const parts = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Makassar',
  }).format(date);
  return `${parts.replace(/\./g, ':')} WITA`;
}

export const LiveDateTimeTicker: React.FC = () => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const tanggalStr = formatLiveDateWita(now);
  const jamStr = formatLiveTimeWita(now);

  return (
    <div className="no-print bg-[#0F294A] text-white border-b border-slate-800/80 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center h-8 text-xs">
        <div className="hidden sm:flex items-center gap-2 pr-3 mr-3 border-r border-slate-600/80 shrink-0 font-semibold text-amber-300 tabular-nums">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{jamStr}</span>
        </div>

        <div className="relative flex-1 overflow-hidden">
          <div className="sipas-marquee flex items-center gap-8 whitespace-nowrap w-max">
            <span className="inline-flex items-center gap-2 font-medium tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-semibold text-amber-200">{tanggalStr}</span>
              <span className="text-slate-400">&bull;</span>
              <span className="font-mono font-semibold text-white">{jamStr}</span>
              <span className="text-slate-400">&mdash;</span>
              <span className="text-slate-100">
                Pemerintah Kota Banjarmasin &middot; Dinas Perpustakaan dan Kearsipan &middot; Sistem Peminjaman Aset Barang Milik Daerah (SIPAS DISPERSIP)
              </span>
            </span>

            <span className="inline-flex items-center gap-2 font-medium tabular-nums" aria-hidden="true">
              <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-semibold text-amber-200">{tanggalStr}</span>
              <span className="text-slate-400">&bull;</span>
              <span className="font-mono font-semibold text-white">{jamStr}</span>
              <span className="text-slate-400">&mdash;</span>
              <span className="text-slate-100">
                Pemerintah Kota Banjarmasin &middot; Dinas Perpustakaan dan Kearsipan &middot; Sistem Peminjaman Aset Barang Milik Daerah (SIPAS DISPERSIP)
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
