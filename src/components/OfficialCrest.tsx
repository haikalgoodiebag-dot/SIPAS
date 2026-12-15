import React from 'react';

export const PEMKOT_BANJARMASIN_LOGO = '/assets/aistudio/images_c5a0088f.png';

export const BanjarmasinCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-14 h-16' }) => (
  <img
    src={PEMKOT_BANJARMASIN_LOGO}
    alt="Lambang Pemerintah Kota Banjarmasin"
    className={`object-contain select-none ${className}`}
  />
);

export const OfficialKopSurat: React.FC<{ subtitle?: string }> = ({ subtitle }) => (
  <div className="border-b-[3px] border-double border-slate-900 pb-3 mb-4">
    <div className="flex items-center gap-4">
      <div className="shrink-0">
        <BanjarmasinCrestSvg className="w-16 h-[74px]" />
      </div>
      <div className="flex-1 text-center font-serif text-slate-900">
        <p className="text-sm sm:text-base font-semibold tracking-wide uppercase">
          Pemerintah Kota Banjarmasin
        </p>
        <p className="text-base sm:text-xl font-bold tracking-tight uppercase mt-0.5">
          Dinas Perpustakaan dan Kearsipan
        </p>
        <p className="text-[11px] sm:text-xs text-slate-800 mt-0.5">
          Jalan K.S. Tubun RT.05 RW.01 Banjarmasin Kode Pos 70241
        </p>
        <p className="text-[11px] sm:text-xs text-slate-800">
          Telepon (0511) 3362523 Faks. (0511) 3362523
        </p>
        <p className="text-[11px] sm:text-xs text-slate-800">
          Laman: dispersip.banjarmasinkota.go.id &nbsp; Pos-el: arsipusdok@gmail.com
        </p>
        {subtitle && (
          <p className="text-xs text-slate-600 mt-1 italic">{subtitle}</p>
        )}
      </div>
      <div className="w-12 hidden sm:block shrink-0" aria-hidden="true" />
    </div>
  </div>
);
