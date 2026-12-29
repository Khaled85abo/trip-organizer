import { useMemo } from 'react';
import QRCodeLib from 'qrcode';

/** A QR code as plain SVG squares: no images, no injected markup, sharp at any size. */
export function QrCodeSvg({ payload, label }: { payload: string; label: string }) {
  const path = useMemo(() => {
    const { modules } = QRCodeLib.create(payload, { errorCorrectionLevel: 'M' });
    const parts: string[] = [];
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++)
        if (modules.get(y, x)) parts.push(`M${x + 2} ${y + 2}h1v1h-1z`);
    return { d: parts.join(''), size: modules.size + 4 };
  }, [payload]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${path.size} ${path.size}`}
      className="aspect-square w-full max-w-72"
      shapeRendering="crispEdges"
    >
      <rect width={path.size} height={path.size} fill="#FFFFFF" />
      <path d={path.d} fill="#000000" />
    </svg>
  );
}
