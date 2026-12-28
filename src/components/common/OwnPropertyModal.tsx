'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';
import {
  closeOwnPropertyPrompt,
  OWN_PROPERTY_DIALOG_COPY,
  subscribeOwnPropertyPrompt,
  type OwnPropertyActionKind,
} from '@/lib/buyerActionGuard';

export function OwnPropertyModal() {
  const [prompt, setPrompt] = useState<{ open: boolean; kind: OwnPropertyActionKind }>({
    open: false,
    kind: 'general',
  });
  const [mounted, setMounted] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => subscribeOwnPropertyPrompt(setPrompt), []);

  useEffect(() => {
    if (!prompt.open) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        closeOwnPropertyPrompt();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [prompt.open]);

  if (!prompt.open || !mounted) return null;
  const copy = OWN_PROPERTY_DIALOG_COPY[prompt.kind] || OWN_PROPERTY_DIALOG_COPY.general;

  return createPortal(
    <div className="fixed inset-0 z-[1010] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={closeOwnPropertyPrompt}
        aria-hidden
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="own-property-title"
        className="relative w-full max-w-[400px] rounded-[22px] bg-white px-6 pb-6 pt-7 text-center shadow-[0_24px_60px_rgba(15,23,42,0.25)] sm:px-8"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <AlertCircle size={24} strokeWidth={2} />
          </div>
        </div>
        <h2 id="own-property-title" className="mt-4 text-[20px] font-bold text-slate-900">
          {copy.title}
        </h2>
        <p className="mx-auto mt-1.5 max-w-[320px] text-[14px] leading-relaxed text-slate-500">
          {copy.message}
        </p>
        <button
          ref={okRef}
          type="button"
          onClick={closeOwnPropertyPrompt}
          className="mt-6 w-full rounded-xl bg-[#1B459B] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#163a82]"
        >
          OK
        </button>
      </div>
    </div>,
    document.body,
  );
}
