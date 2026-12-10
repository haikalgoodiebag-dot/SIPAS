import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeStampProps {
  value: string;
  size?: number;
  caption?: string;
}

export const QrCodeStamp: React.FC<QrCodeStampProps> = ({ value, size = 104, caption }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#0F294A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center">
      <div
        className="border border-slate-300 bg-white p-1.5 rounded"
        style={{ width: size + 14, height: size + 14 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt="Stempel QR Code TTE"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full bg-slate-100 flex items-center justify-center text-[10px] text-slate-500">
            QR TTE
          </div>
        )}
      </div>
      {caption && <span className="text-[10px] font-mono text-slate-600 mt-1 text-center">{caption}</span>}
    </div>
  );
};
