'use client';

/**
 * Inline date + time-slot picker for site visits. Same slots as the mobile
 * app's ScheduleVisitModal; days and slots already past cannot be chosen
 * (the server refuses visits that are not in the future).
 * `value` / `onChange` use the local "YYYY-MM-DDTHH:mm" format.
 */
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const SLOT_GROUPS = [
  { label: 'Morning', hours: [8, 9, 10, 11] },
  { label: 'Afternoon', hours: [12, 14, 15, 16] },
  { label: 'Evening', hours: [17, 18, 19, 20] },
];
const HOURS = SLOT_GROUPS.flatMap((g) => g.hours);
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad = (n: number) => String(n).padStart(2, '0');
const toValue = (d: Date, hour: number) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
const isOpen = (d: Date, hour: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour).getTime() > Date.now();
const firstOpen = (d: Date) => HOURS.find((h) => isOpen(d, h));
const slotLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]';

export default function VisitDateTimePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const parsed = new Date(value);
  const selected = Number.isNaN(parsed.getTime()) ? null : parsed;
  const now = new Date();
  const [month, setMonth] = useState(() => {
    const d = selected ?? now;
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const atFirstMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  // Keep the chosen time when it is still open on the new day.
  const pickDay = (d: Date) => {
    const keep = selected && HOURS.includes(selected.getHours()) && isOpen(d, selected.getHours()) ? selected.getHours() : firstOpen(d);
    if (keep !== undefined) onChange(toValue(d, keep));
  };

  const navBtn = `flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent ${focusRing}`;

  return (
    <div data-testid="visit-picker" className="grid gap-5 sm:grid-cols-[1fr_230px] sm:gap-6">
      <div role="group" aria-label="Choose a date">
        <div className="flex items-center justify-between">
          <p aria-live="polite" className="text-sm font-bold text-slate-900">
            {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
          </p>
          <div className="flex gap-1">
            <button type="button" aria-label="Previous month" disabled={atFirstMonth} onClick={() => move(-1)} className={navBtn}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" aria-label="Next month" onClick={() => move(1)} className={navBtn}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-xs font-medium text-slate-500">
          {WEEKDAYS.map((w) => <span key={w} className="py-1.5">{w}</span>)}
        </div>
        {/* Six rows of space on wider screens, so the dialog does not jump between months. */}
        <div className="grid sm:min-h-[240px] auto-rows-[40px] grid-cols-7 justify-items-center">
          {Array.from({ length: days }, (_, i) => {
            const d = new Date(month.getFullYear(), month.getMonth(), i + 1);
            const active = selected?.toDateString() === d.toDateString();
            const today = now.toDateString() === d.toDateString();
            const disabled = firstOpen(d) === undefined;
            return (
              <button
                key={i}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                aria-current={today ? 'date' : undefined}
                aria-label={d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                onClick={() => pickDay(d)}
                style={i === 0 ? { gridColumnStart: d.getDay() + 1 } : undefined}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-sm transition disabled:cursor-not-allowed disabled:font-normal disabled:text-slate-300 ${focusRing} ${
                  active
                    ? 'bg-[#087ed9] font-bold text-white'
                    : `font-medium text-slate-800 enabled:hover:bg-sky-50 ${today ? 'ring-1 ring-inset ring-slate-300' : ''}`
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>

      <div role="group" aria-label="Choose a time" className="space-y-3 sm:border-l sm:border-slate-100 sm:pl-6">
        {SLOT_GROUPS.map((g) => (
          <div key={g.label}>
            <p className="mb-1.5 text-xs font-medium text-slate-500">{g.label}</p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-2">
              {g.hours.map((h) => {
                const active = selected?.getHours() === h && selected.getMinutes() === 0;
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={!selected || !isOpen(selected, h)}
                    aria-pressed={active}
                    onClick={() => selected && onChange(toValue(selected, h))}
                    className={`h-9 cursor-pointer rounded-lg border text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:border-slate-100 disabled:font-normal disabled:text-slate-300 ${focusRing} ${
                      active ? 'border-[#087ed9] bg-[#087ed9] text-white' : 'border-slate-200 text-slate-700 enabled:hover:border-[#087ed9] enabled:hover:text-[#087ed9]'
                    }`}
                  >
                    {slotLabel(h)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
