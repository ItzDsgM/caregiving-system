import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageTransition } from '@/components/motion';
import { JobOffersBoardView } from '@/components/public/JobOffersBoardView';

export const metadata: Metadata = {
  title: 'Ofertas Abiertas | Portal Cuidador',
  description:
    'Explora ofertas de empleo abiertas y postula directamente desde tu panel de cuidador profesional.',
};

function PortalOffersFallback() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-64 motion-safe:animate-pulse rounded bg-slate-200" />
      <div className="h-24 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white" />
      <div className="space-y-4">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-44 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white"
          />
        ))}
      </div>
    </div>
  );
}

export default function CaregiverJobOffersPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PortalOffersFallback />}>
        <JobOffersBoardView mode="portal" basePath="/caregiver/job-offers" />
      </Suspense>
    </PageTransition>
  );
}
