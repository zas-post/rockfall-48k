import React, { useEffect, useState } from 'react';
import { UI_TEXT } from '../game/i18n';
import { AdPlacement, Language } from '../game/types';

interface AdPreviewModalProps {
  lang: Language;
  placement: AdPlacement | null;
  onComplete: (placement: AdPlacement) => void;
  onCancel: () => void;
}

export const AdPreviewModal: React.FC<AdPreviewModalProps> = ({
  lang,
  placement,
  onComplete,
  onCancel,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(4);

  useEffect(() => {
    if (!placement) return;
    setSecondsLeft(4);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [placement]);

  if (!placement) return null;

  const t = UI_TEXT[lang].adModal;
  const info = t.placements[placement];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#131720] border border-slate-700 rounded-xl p-6 text-center shadow-2xl">
        <p className="text-xs font-mono text-amber-400 mb-2">{t.badge}</p>
        <h2 className="font-display text-xl font-bold text-white mb-2">
          {info.title}
        </h2>
        <p className="text-sm text-cyan-300 mb-4">{info.reward}</p>
        <p className="text-xs text-slate-400 leading-relaxed mb-6">{t.desc}</p>

        <div className="flex items-center justify-center gap-3">
          {secondsLeft > 0 ? (
            <button
              type="button"
              disabled
              className="px-5 py-2.5 rounded-lg bg-slate-800 text-slate-400 font-mono text-xs cursor-not-allowed"
            >
              {t.wait(secondsLeft)}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onComplete(placement)}
              className="px-5 py-2.5 rounded-lg bg-[#00E5FF] hover:bg-[#38BDF8] text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              {t.claim}
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm transition-colors cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
