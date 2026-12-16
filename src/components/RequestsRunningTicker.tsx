import React from 'react';
import { FileText } from 'lucide-react';

export interface RequestTickerItem {
  id: string;
  nomorPermohonan: string;
  namaAset: string;
  bidangPemohon: string;
  status: string;
  tanggalLabel?: string;
}

interface RequestsRunningTickerProps {
  items: RequestTickerItem[];
  loading?: boolean;
  onSelectItem?: (item: RequestTickerItem) => void;
}

export const RequestsRunningTicker: React.FC<RequestsRunningTickerProps> = ({
  items,
  loading = false,
  onSelectItem,
}) => {
  // Prioritize newly submitted requests ("Diajukan") first, then remaining active items
  const orderedItems = [...items].sort((a, b) => {
    const aNew = a.status === 'Diajukan' ? 0 : 1;
    const bNew = b.status === 'Diajukan' ? 0 : 1;
    return aNew - bNew;
  });

  // Ensure each marquee half has enough entries so scrolling feels continuous even with 1–2 requests
  const baseSequence: RequestTickerItem[] =
    orderedItems.length === 0
      ? []
      : orderedItems.length === 1
        ? [orderedItems[0], orderedItems[0], orderedItems[0]]
        : orderedItems.length === 2
          ? [orderedItems[0], orderedItems[1], orderedItems[0], orderedItems[1]]
          : orderedItems;

  const renderTrackItems = (copyPrefix: string, isDuplicate = false) =>
    baseSequence.map((item, idx) => {
      const isBaru = item.status === 'Diajukan';
      const content = (
        <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
          <span className="font-mono font-semibold text-[#0B1F3A] tabular-nums">{item.nomorPermohonan}</span>
          <span className="text-slate-300" aria-hidden="true">
            &middot;
          </span>
          <span className="font-medium text-slate-900">{item.namaAset}</span>
          <span className="text-slate-300" aria-hidden="true">
            &middot;
          </span>
          <span className="text-slate-600">{item.bidangPemohon}</span>
          <span className="text-slate-300" aria-hidden="true">
            &middot;
          </span>
          <span className={`font-semibold ${isBaru ? 'text-blue-700' : 'text-slate-700'}`}>
            {isBaru ? 'Baru Diajukan' : item.status}
          </span>
          {item.tanggalLabel && (
            <>
              <span className="text-slate-300" aria-hidden="true">
                &middot;
              </span>
              <span className="text-slate-500 tabular-nums">{item.tanggalLabel}</span>
            </>
          )}
        </span>
      );

      return (
        <span
          key={`${copyPrefix}_${item.id}_${idx}`}
          className="inline-flex items-center gap-6"
          aria-hidden={isDuplicate ? true : undefined}
        >
          {onSelectItem && !isDuplicate ? (
            <button
              type="button"
              onClick={() => onSelectItem(item)}
              className="hover:underline underline-offset-4 decoration-[#0B1F3A]/40 cursor-pointer transition-opacity hover:opacity-80"
              title={`Buka atau tindak lanjuti berkas ${item.nomorPermohonan}`}
            >
              {content}
            </button>
          ) : (
            content
          )}
          <span className="text-slate-300 select-none" aria-hidden="true">
            |
          </span>
        </span>
      );
    });

  return (
    <div className="no-print bg-white border-b border-slate-200/90 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center h-9 text-xs gap-3">
        <div className="flex items-center gap-1.5 pr-3 border-r border-slate-200 shrink-0 text-[#0B1F3A] font-semibold whitespace-nowrap">
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>Berkas Pengajuan</span>
          {!loading && orderedItems.length > 0 && (
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">({orderedItems.length})</span>
          )}
        </div>

        {loading ? (
          <span className="text-slate-500 truncate">Memuat berkas pengajuan terbaru...</span>
        ) : baseSequence.length === 0 ? (
          <span className="text-slate-500 truncate">Belum ada berkas pengajuan aktif yang menunggu tindak lanjut.</span>
        ) : (
          <div className="relative flex-1 overflow-hidden">
            <div className="sipas-marquee-slow flex items-center gap-6 whitespace-nowrap w-max">
              {renderTrackItems('a', false)}
              {renderTrackItems('b', true)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
