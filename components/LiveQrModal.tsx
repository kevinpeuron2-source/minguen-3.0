import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Copy, Check, QrCode } from 'lucide-react';

interface LiveQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  title?: string;
}

export const LiveQrModal: React.FC<LiveQrModalProps> = ({
  isOpen,
  onClose,
  url,
  title = 'Partager Minguen Live',
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is restricted
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[300] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-slate-900 rounded-[2.5rem] p-8 w-full max-w-md shadow-2xl text-center space-y-6 animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-indigo-600">
            <QrCode size={22} />
            <h3 className="text-lg font-black uppercase tracking-tight text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="bg-white p-6 rounded-3xl border-2 border-slate-100 inline-flex items-center justify-center shadow-inner">
          <QRCodeSVG value={url} size={270} level="M" includeMargin={false} />
        </div>

        <div className="space-y-3">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Scannez ce QR Code pour suivre la course en direct
          </p>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-mono text-slate-600 break-all select-all">
            {url}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className={`w-full py-3.5 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2 transition-all ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-white hover:bg-indigo-600'
            }`}
          >
            {copied ? <><Check size={16} /> Lien copié !</> : <><Copy size={16} /> Copier le lien</>}
          </button>
        </div>
      </div>
    </div>
  );
};
