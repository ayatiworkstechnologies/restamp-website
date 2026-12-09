"use client";

import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';
import { dealerCard } from '@/app/dealer/dashboard/ui';

/**
 * Legacy route /dealer/dashboard/leads/[id]:
 * Individual Dealer CRM lead records are not backed by a separate backend API;
 * Dealer leads and activity are managed through the 5-tab Leads & Activity view
 * (/dealer/dashboard/leads).
 */
export default function DealerLeadDetailsPage() {
  return (
    <div className={`${dealerCard} mx-auto max-w-lg py-16 px-6 text-center space-y-3`} data-testid="dealer-lead-detail-unavailable">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Users size={22} />
      </div>
      <h1 className="text-lg font-bold text-slate-900">Lead detail view unavailable</h1>
      <p className="text-sm text-slate-500">
        Dealer leads and property interactions (Wishlist, Calls, Messages, Visits, and Viewed properties) are managed directly in Leads &amp; Activity.
      </p>
      <div className="pt-2">
        <Link
          href="/dealer/dashboard/leads"
          data-testid="dealer-lead-detail-back"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#087ed9] px-5 text-sm font-semibold text-white hover:bg-sky-600 transition"
        >
          <ArrowLeft size={16} /> Back to Leads &amp; Activity
        </Link>
      </div>
    </div>
  );
}
