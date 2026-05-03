import { useEffect, useRef } from 'react';
import type { ProcessResult } from '../lib/processor';
import { renderStencilToCanvas, renderColoredStencilToCanvas } from '../lib/processor';

type Props = {
  originalSrc: string;
  result: ProcessResult | null;
  grid: boolean;
  numbers: boolean;
  processing: boolean;
  editMode: 'none' | 'merge' | 'delete';
  onRegionClick?: (regionId: number) => void;
  mergeSelected: number | null;
  eyedropperActive: number | null;
  onEyedropperPick?: (hex: string) => void;
};

export function Preview({
  originalSrc, result, grid, numbers, processing, editMode, onRegionClick, mergeSelected,
  eyedropperActive, onEyedropperPick,
}: Props) {
  const stencilCanvasRef = useRef<HTMLCanvasElement>(null);
  const coloredCanvasRef = useRef<HTMLCanvasElement>(null);
  const originalImgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!result) return;
    if (stencilCanvasRef.current) {
      const c = renderStencilToCanvas(result, { withNumbers: numbers, grid: grid ? 16 : 0, scale: 2 });
      const target = stencilCanvasRef.current;
      target.width = c.width;
      target.height = c.height;
      target.getContext('2d')!.drawImage(c, 0, 0);
    }
    if (coloredCanvasRef.current) {
      const c = renderColoredStencilToCanvas(result, { withNumbers: numbers, grid: grid ? 16 : 0, scale: 2 });
      const target = coloredCanvasRef.current;
      target.width = c.width;
      target.height = c.height;
      target.getContext('2d')!.drawImage(c, 0, 0);
    }
  }, [result, grid, numbers]);

  const handleStencilClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!result || !onRegionClick || editMode === 'none') return;
    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * result.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * result.height);
    if (x < 0 || y < 0 || x >= result.width || y >= result.height) return;
    const regionId = result.labels[y * result.width + x];
    onRegionClick(regionId);
  };

  const handleOriginalClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (eyedropperActive === null || !onEyedropperPick) return;
    const img = e.currentTarget;
    const rect = img.getBoundingClientRect();
    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;
    const scale = Math.min(rect.width / naturalW, rect.height / naturalH);
    const renderedW = naturalW * scale;
    const renderedH = naturalH * scale;
    const offsetX = (rect.width - renderedW) / 2;
    const offsetY = (rect.height - renderedH) / 2;
    const px = e.clientX - rect.left - offsetX;
    const py = e.clientY - rect.top - offsetY;
    if (px < 0 || py < 0 || px > renderedW || py > renderedH) return;
    const sx = Math.floor((px / renderedW) * naturalW);
    const sy = Math.floor((py / renderedH) * naturalH);
    const c = document.createElement('canvas');
    c.width = naturalW; c.height = naturalH;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const pixel = ctx.getImageData(sx, sy, 1, 1).data;
    const hex = '#' + [pixel[0], pixel[1], pixel[2]].map(v => v.toString(16).padStart(2, '0')).join('');
    onEyedropperPick(hex);
  };

  return (
    <div className="w-full">
      {processing && (
        <div className="mb-3 flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
          <div className="w-3 h-3 rounded-full bg-neutral-900 dark:bg-neutral-100 animate-pulse" />
          Processing...
        </div>
      )}

      {eyedropperActive !== null && (
        <div className="mb-2 text-xs bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 rounded-full px-3 py-1 inline-block">
          Eyedropper active: click the original image to pick color for swatch {eyedropperActive + 1}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">Original</div>
          <div className="rounded-2xl overflow-hidden bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 aspect-square flex items-center justify-center">
            <img
              ref={originalImgRef}
              src={originalSrc}
              alt="original"
              crossOrigin="anonymous"
              onClick={handleOriginalClick}
              style={{ cursor: eyedropperActive !== null ? 'crosshair' : 'default' }}
              className="max-w-full max-h-full object-contain"
            />
          </div>
        </div>
        <div>
          <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
            Stencil {mergeSelected !== null && <span className="ml-2 text-neutral-800 dark:text-neutral-200">(select region to merge)</span>}
          </div>
          <div className="rounded-2xl overflow-hidden bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 aspect-square flex items-center justify-center">
            {result ? (
              <canvas
                ref={stencilCanvasRef}
                onClick={handleStencilClick}
                style={{ cursor: editMode !== 'none' ? 'crosshair' : 'default' }}
                className="max-w-full max-h-full object-contain"
              />
            ) : (
              <div className="text-neutral-400 dark:text-neutral-500 text-sm">Stencil will appear here</div>
            )}
          </div>
        </div>
        <div className="md:col-span-2 xl:col-span-1">
          <div className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">Colored</div>
          <div className="rounded-2xl overflow-hidden bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 aspect-square flex items-center justify-center">
            {result ? (
              <canvas ref={coloredCanvasRef} className="max-w-full max-h-full object-contain" />
            ) : (
              <div className="text-neutral-400 dark:text-neutral-500 text-sm">Colored preview will appear here</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
