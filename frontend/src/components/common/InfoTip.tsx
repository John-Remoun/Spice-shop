import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface InfoTipProps {
  title: string;
  lines: string[];
  className?: string;
}

const POPOVER_WIDTH = 288;

export function InfoTip({ title, lines, className = '' }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);

  const show = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - POPOVER_WIDTH / 2), window.innerWidth - POPOVER_WIDTH - 8);
    setPos({ top: r.bottom + 6, left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (!btnRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={title}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          open ? setOpen(false) : show();
        }}
        onMouseEnter={show}
        onMouseLeave={() => setOpen(false)}
        className={`inline-flex items-center justify-center rounded-full text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors align-middle ${className}`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div
          role="tooltip"
          dir="rtl"
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
          className="z-[100] pointer-events-none rounded-xl border border-emerald-200 dark:border-[#2D4532] bg-white dark:bg-[#152319] shadow-xl p-3 text-start normal-case"
        >
          <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 mb-1.5">{title}</div>
          <ul className="space-y-1 text-[11px] leading-relaxed font-medium text-gray-700 dark:text-gray-200 list-disc ps-4">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
