"use client";

import { Suspense } from 'react';
import SalesLeads from '@/components/dealer/views/SalesLeads';

export default function DealerLeadsPage() {
  // SalesLeads reads the URL's search params, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <SalesLeads />
    </Suspense>
  );
}
