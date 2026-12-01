import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageTransition } from '@/components/motion';
import { JobOfferDetailView } from '@/components/public/JobOfferDetailView';

export const metadata: Metadata = {
  title: 'Detalle de Oferta | Portal Cuidador',
  description:
    'Revisa los turnos requeridos, presupuesto y detalles de la oferta de cuidado y envía tu postulación desde tu panel.',
};

function PortalOfferDetailFallback() {
  return (
    <div className="space-y-6">
      <div className="h-5 w-48 motion-safe:animate-pulse rounded bg-slate-200" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="h-44 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white" />
          <div className="h-64 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white" />
        </div>
        <div className="h-72 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white lg:col-span-4" />
      </div>
    </div>
  );
}

async function CaregiverJobOfferDetailResolved({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <JobOfferDetailView
      offerId={id}
      mode="portal"
      basePath="/caregiver/job-offers"
    />
  );
}

export default function CaregiverJobOfferDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <PageTransition>
      <Suspense fallback={<PortalOfferDetailFallback />}>
        <CaregiverJobOfferDetailResolved params={params} />
      </Suspense>
    </PageTransition>
  );
}
