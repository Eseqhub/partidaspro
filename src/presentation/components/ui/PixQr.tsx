'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR Code do Pix desenhado no próprio aparelho (o código não sai para outro site). */
export function PixQr({ code, size = 200 }: { code: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    QRCode.toDataURL(code, { errorCorrectionLevel: 'M', margin: 2, width: size * 2, color: { dark: '#000000', light: '#ffffff' } })
      .then(url => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [code, size]);

  if (!code || !src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt="QR Code do Pix" style={{ imageRendering: 'pixelated', background: '#fff' }} />;
}
