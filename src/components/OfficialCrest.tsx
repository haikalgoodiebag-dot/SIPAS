import React from 'react';

export const BanjarmasinCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-14 h-16' }) => (
  <svg
    viewBox="0 0 80 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Lambang Kota Banjarmasin"
  >
    <path
      d="M40 4L74 14V45C74 66 58.5 83.5 40 92C21.5 83.5 6 66 6 45V14L40 4Z"
      fill="#0F294A"
      stroke="#B45309"
      strokeWidth="3"
    />
    <path
      d="M40 10L68 18.5V45C68 62.5 55 77.5 40 85C25 77.5 12 62.5 12 45V18.5L40 10Z"
      fill="#FFFFFF"
      fillOpacity="0.06"
      stroke="#F59E0B"
      strokeWidth="1.2"
    />
    <polygon points="40,16 42.8,22.4 49.6,23 44.4,27.6 46,34.4 40,30.8 34,34.4 35.6,27.6 30.4,23 37.2,22.4" fill="#FBBF24" />
    <path d="M24 44C24 38 31 35 40 35C49 35 56 38 56 44V55H24V44Z" fill="#F8FAFC" fillOpacity="0.92" />
    <rect x="28" y="42" width="24" height="10" rx="1" fill="#0F294A" />
    <path d="M18 62C25 58 33 65 40 62C47 59 55 66 62 62" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M20 68C27 64 34 71 40 68C46 65 53 72 60 68" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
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
