import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy } from 'lucide-react';

interface QrCodeDisplayProps {
  roomCode: string;
  size?: number;
}

export function QrCodeDisplay({ roomCode, size = 240 }: QrCodeDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?join=${encodeURIComponent(roomCode)}`
      : `/?join=${roomCode}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: size,
      margin: 2,
      color: {
        dark: '#09080E',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [joinUrl, size]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="rounded-2xl bg-white p-3.5 shadow-xl shadow-violet-950/40">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR Code pour rejoindre le salon ${roomCode}`}
            width={size}
            height={size}
            className="block rounded-lg"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex items-center justify-center rounded-lg bg-slate-100 text-xs font-medium text-slate-500"
          >
            Génération du QR...
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#1B1728] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-violet-500/40 hover:bg-[#231E34] whitespace-nowrap shrink-0"
      >
        {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-violet-400" />}
        <span>{copied ? 'Lien copié' : 'Copier le lien d’invitation'}</span>
      </button>
    </div>
  );
}
