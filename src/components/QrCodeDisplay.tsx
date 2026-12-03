import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeDisplayProps {
  value: string;
  size?: number;
  label?: string;
  className?: string;
}

export function QrCodeDisplay({
  value,
  size = 220,
  label = 'Código QR del evento',
  className = '',
}: QrCodeDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: Math.max(size * 2, 512),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#090B0E',
        light: '#FFFFFF',
      },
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
    <div
      className={`inline-flex items-center justify-center bg-white rounded-xl p-3 ${className}`}
      style={{ width: size + 24, height: size + 24 }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={label}
          width={size}
          height={size}
          className="block rounded-md"
        />
      ) : (
        <div
          className="bg-[#E5E7EB] animate-pulse rounded-md"
          style={{ width: size, height: size }}
        />
      )}
    </div>
  );
}

export async function downloadQrPng(value: string, filename: string): Promise<void> {
  const dataUrl = await QRCode.toDataURL(value, {
    width: 1024,
    margin: 3,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#090B0E',
      light: '#FFFFFF',
    },
  });
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = `${filename}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
