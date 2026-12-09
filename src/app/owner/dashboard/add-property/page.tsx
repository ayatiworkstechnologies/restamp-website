"use client";

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import PostPropertyWizard from '@/components/owner/PostPropertyWizard';
import { getMySubscriptions } from '@/lib/api/subscriptions';
import { card } from '../ui';

function AddPropertyContent() {
  const searchParams = useSearchParams();
  const rawEdit = searchParams.get('edit');
  const rawStep = searchParams.get('step');
  const rawDraft = searchParams.get('draft');
  const parsedDraft = rawDraft ? Number(rawDraft) : NaN;
  const resumeDraftId = Number.isInteger(parsedDraft) && parsedDraft > 0 ? parsedDraft : null;
  const parsedEdit = rawEdit ? Number(rawEdit) : NaN;
  const editListingId = Number.isInteger(parsedEdit) && parsedEdit > 0 ? parsedEdit : null;
  const parsedStep = rawStep ? Number(rawStep) : NaN;
  const initialStep = Number.isInteger(parsedStep) && parsedStep >= 1 && parsedStep <= 7 ? parsedStep : null;

  const [limitReached, setLimitReached] = useState<boolean | null>(editListingId ? false : null);

  // Checked once on entry for new listings using GET /subscriptions/me.
  // Editing an existing listing (?edit=) never counts against listing quota.
  useEffect(() => {
    if (editListingId) {
      setLimitReached(false);
      return;
    }
    getMySubscriptions()
      .then((me) => {
        const u = me.subscriptions.OWNER?.usage || {};
        setLimitReached(typeof u.listings_remaining === 'number' && u.listings_remaining <= 0);
      })
      .catch(() => setLimitReached(false));
  }, [editListingId]);

  if (limitReached === null) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {editListingId ? 'Edit property' : 'Add a property'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {editListingId
            ? 'Update your property details, location, or photos and save your changes.'
            : 'Fill in the property details step by step. Your listing will go live once verified.'}
        </p>
      </div>
      {limitReached ? (
        <div className={`${card} py-14 text-center`}>
          <p className="font-semibold text-slate-900">You&apos;ve reached your plan&apos;s listing limit.</p>
          <p className="mt-1 text-sm text-slate-500">Upgrade your plan to list more properties.</p>
          <Link
            href="/owner/payment"
            className="inline-flex items-center justify-center mt-5 rounded-xl bg-[#087ed9] px-5 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition"
          >
            Upgrade plan
          </Link>
        </div>
      ) : (
        <PostPropertyWizard
          doneHref="/owner/dashboard/properties"
          doneLabel="View my properties"
          editListingId={editListingId}
          initialStep={initialStep}
          resumeDraftId={editListingId ? null : resumeDraftId}
        />
      )}
    </div>
  );
}

export default function OwnerAddPropertyPage() {
  return (
    <Suspense fallback={null}>
      <AddPropertyContent />
    </Suspense>
  );
}
