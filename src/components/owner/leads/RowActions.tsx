"use client";

/** Icon-only row actions: every icon has an accessible name and a matching tooltip on hover/focus. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

const base = 'inline-flex h-10 w-10 items-center justify-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]';
export const iconBtn = `${base} cursor-pointer text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-wait disabled:opacity-60`;
export const iconBtnPrimary = `${base} cursor-pointer text-[#087ed9] hover:bg-sky-100`;
export const iconBtnOff = `${base} cursor-not-allowed text-slate-300`;

/** Wraps one icon control. The control itself must carry aria-label={label}. */
export function IconTip({ label, hidden = false, children }: { label: string; hidden?: boolean; children: ReactNode }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      {!hidden && (
        <span
          aria-hidden="true"
          data-tooltip={label}
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:visible group-has-[:focus-visible]/tip:opacity-100"
        >
          {label}
        </span>
      )}
    </span>
  );
}

export type OverflowItem = { label: string; icon: ReactNode; onSelect: () => void; testId?: string };

/** "..." menu for secondary actions. Closes on selection, outside click and Escape. */
export function OverflowMenu({ items, testId }: { items: OverflowItem[]; testId?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return setOpen(false);
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const all = Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
      const at = all.indexOf(document.activeElement as HTMLElement);
      all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative inline-flex">
      <IconTip label="More actions" hidden={open}>
        <button
          ref={trigger}
          type="button"
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={open}
          data-testid={testId}
          onClick={() => setOpen((o) => !o)}
          className={`${iconBtn} ${open ? 'bg-slate-100 text-slate-900' : ''}`}
        >
          <MoreHorizontal size={18} />
        </button>
      </IconTip>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-40 mt-1 min-w-[160px] rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              data-testid={it.testId}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
            >
              {it.icon} {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
