"use client";

import { confirmDialog } from "@/components/common/confirm-dialog";
import { useState } from 'react';
import Link from 'next/link';
import { formatVisit, updateVisitStatus, useOwnerLeads, visitBucket, type VisitStatus } from '@/lib/ownerLeads';
import { visitActions, visitLabel } from '@/lib/leadCore';
import { card } from '../ui';
import { CalendarCheck, Phone } from 'lucide-react';

const TABS = ['Awaiting', 'Upcoming', 'Completed'] as const;

const tone = (s: VisitStatus) =>
  s === 'CONFIRMED' ? 'bg-amber-50 text-amber-700'
  : s === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700'
  : s === 'CANCELLED' || s === 'REJECTED' ? 'bg-red-50 text-red-600'
  : s === 'DECLINED' ? 'bg-slate-100 text-slate-500'
  : 'bg-sky-50 text-[#087ed9]';

export default function OwnerVisitsPage() {
  const { visits } = useOwnerLeads();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Awaiting');
  const list = visits
    .filter((v) => visitBucket(v) === tab)
    .sort((a, b) => (tab === 'Completed' ? b.scheduledAt.localeCompare(a.scheduledAt) : a.scheduledAt.localeCompare(b.scheduledAt)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Site Visits</h1>
        <p className="mt-1 text-sm text-slate-500">Confirm, complete or cancel buyer visits to your properties.</p>
      </div>

      <div className="inline-flex rounded-[16px] border border-slate-200 bg-white p-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`cursor-pointer rounded-[12px] px-5 py-2.5 text-sm font-semibold transition ${tab === t ? 'bg-[#087ed9] text-white' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {t} <span className={tab === t ? 'text-sky-100' : 'text-slate-400'}>{visits.filter((v) => visitBucket(v) === t).length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className={`${card} py-16 text-center`}>
          <CalendarCheck className="mx-auto text-slate-300" size={32} />
          <p className="mt-3 font-semibold text-slate-900">No {tab.toLowerCase()} visits</p>
          <p className="mt-1 text-sm text-slate-500">Propose a visit from the Leads page to get started.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => (
            <article key={v.id} className={`${card} flex flex-col p-5`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{v.customerName}</p>
                  <p className="truncate text-xs text-slate-500">{v.propertyTitle}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tone(v.status)}`}>{visitLabel({ status: v.status, rescheduled_at: v.rescheduledAt ?? null })}</span>
              </div>
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800">
                <CalendarCheck size={16} className="text-[#087ed9]" /> {formatVisit(v.scheduledAt)}
              </p>
              {v.note && <p className="mt-2 text-sm text-slate-600">{v.note}</p>}
              <div className="mt-auto flex flex-wrap gap-3 pt-5">
                {v.phone && (
                  <a href={`tel:${v.phone.replace(/\s/g, '')}`} aria-label={`Call ${v.customerName}`} className="inline-flex h-11 w-11 items-center justify-center rounded-[16px] bg-slate-100 text-slate-900 transition hover:bg-slate-200">
                    <Phone size={17} />
                  </a>
                )}
                {visitActions({ actions: v.actions }).map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    onClick={async () => {
                      const body = a.key === 'confirm' ? `Confirm the visit on ${formatVisit(v.scheduledAt)}?` : a.body;
                      if (await confirmDialog({ title: a.title, body, confirmLabel: a.label, cancelLabel: 'Not Now', tone: a.danger ? 'danger' : 'default' }))
                        updateVisitStatus(v.id, a.status);
                    }}
                    className={`inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-[16px] px-4 text-sm font-semibold transition ${
                      a.danger ? 'bg-slate-100 text-slate-900 hover:bg-slate-200' : 'bg-[#087ed9] text-white hover:bg-sky-600'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
                {v.leadId && (
                  <Link href={`/owner/dashboard/leads/${v.leadId}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-[16px] bg-slate-100 px-4 text-sm font-semibold text-slate-900 transition hover:bg-slate-200">
                    Open Lead
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
