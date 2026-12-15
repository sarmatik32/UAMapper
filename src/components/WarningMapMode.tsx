import React, { useEffect } from 'react';

interface WarningMapModeProps {
  onClose: () => void;
}

const WARNING_MAP_URL = 'https://warningmap.org.ua/';

export function WarningMapMode({ onClose }: WarningMapModeProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <section
      className="fixed inset-0 z-[2000] flex flex-col bg-slate-950"
      aria-label="WarningMap"
    >
      <header className="relative z-10 flex min-h-14 shrink-0 items-center gap-2 border-b border-white/10 bg-slate-950/95 px-3 py-2 text-white shadow-lg backdrop-blur sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 3 21 19H3L12 3Z" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M12 9v4m0 3h.01" strokeLinecap="round" />
            </svg>
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold sm:text-base">WarningMap</div>
            <div className="hidden text-[11px] text-slate-400 sm:block">Зовнішня інтерактивна карта попереджень</div>
          </div>
        </div>

        <a
          href={WARNING_MAP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10 sm:text-sm"
        >
          <span className="hidden sm:inline">Відкрити окремо</span>
          <span className="sm:hidden">Окремо</span>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M14 4h6v6m-10 4L20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-xs font-bold text-white transition hover:bg-blue-500 sm:text-sm"
          aria-label="Повернутися до основної карти"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="hidden sm:inline">До основної карти</span>
          <span className="sm:hidden">Назад</span>
        </button>
      </header>

      <div className="relative min-h-0 flex-1 bg-slate-900">
        <iframe
          title="WarningMap — інтерактивна карта попереджень"
          src={WARNING_MAP_URL}
          className="absolute inset-0 h-full w-full border-0 bg-slate-900"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="fullscreen; geolocation"
          allowFullScreen
        />
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[1] flex justify-center sm:justify-start">
          <div className="pointer-events-auto max-w-full rounded-xl border border-white/10 bg-slate-950/85 px-3 py-2 text-[11px] leading-4 text-slate-300 shadow-lg backdrop-blur">
            Якщо карта не відображається через обмеження вбудовування, натисніть «Відкрити окремо».
          </div>
        </div>
      </div>
    </section>
  );
}
