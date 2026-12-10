import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  value?: string;
  onChange?: (dataUrl: string) => void;
  readOnly?: boolean;
  compact?: boolean;
  helperText?: string;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  value,
  onChange,
  readOnly = false,
  compact = false,
  helperText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasInk, setHasInk] = useState(Boolean(value));

  const width = compact ? 240 : 420;
  const height = compact ? 92 : 140;

  useEffect(() => {
    setHasInk(Boolean(value));
  }, [value]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    hasStrokeRef.current = true;
    const pt = getPoint(e);
    ctx.strokeStyle = '#0F294A';
    ctx.lineWidth = compact ? 2 : 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly || !drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;
    setHasInk(true);
    onChange?.(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    hasStrokeRef.current = false;
    setHasInk(false);
    onChange?.('');
  };

  if (readOnly) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-slate-700">{label}</p>
        <div
          className={`border border-slate-200 rounded-md bg-white flex items-center justify-center overflow-hidden ${
            compact ? 'h-20' : 'h-28'
          }`}
        >
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain p-1"
            />
          ) : (
            <span className="text-xs text-slate-400">Belum dibubuhkan</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <PenTool className="w-3.5 h-3.5 text-slate-500" />
          <span>{label}</span>
        </label>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <Eraser className="w-3 h-3" />
          <span>Hapus</span>
        </button>
      </div>

      <div className="relative border border-slate-300 rounded-md bg-white overflow-hidden">
        {value && !hasStrokeRef.current ? (
          <div className="relative">
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className={`w-full object-contain bg-white ${compact ? 'h-24' : 'h-32'}`}
            />
            <div className="px-2.5 py-1 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
              <span>Tanda tangan tersimpan. Klik "Hapus" untuk menggambar ulang.</span>
            </div>
          </div>
        ) : (
          <div className="relative">
            <canvas
              ref={canvasRef}
              width={width}
              height={height}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              style={{ touchAction: 'none' }}
              className={`w-full block cursor-crosshair bg-white ${compact ? 'h-24' : 'h-32'}`}
            />
            {!hasInk && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="text-xs text-slate-400">Goreskan tanda tangan / paraf di area ini</span>
              </div>
            )}
          </div>
        )}
      </div>
      {helperText && <p className="text-[11px] text-slate-500">{helperText}</p>}
    </div>
  );
};
