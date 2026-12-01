import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageTransition } from '@/components/motion';
import { CaregiverDetailView } from '@/components/public/CaregiverDetailView';

export const metadata: Metadata = {
  title: 'Perfil del Cuidador | Portal Cliente',
  description:
    'Consulta la experiencia, verificación documental, disponibilidad y solicita contacto directo desde tu panel de familia.',
};

function PortalCaregiverDetailFallback() {
  return (
    <div className="space-y-6">
      <div className="h-5 w-48 motion-safe:animate-pulse rounded bg-slate-200" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="h-48 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white" />
          <div className="h-64 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white" />
        </div>
        <div className="h-80 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white lg:col-span-4" />
      </div>
    </div>
  );
}

async function ClientCaregiverDetailResolved({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <CaregiverDetailView
      caregiverId={id}
      mode="portal"
      basePath="/client/caregivers"
    />
  );
}

export default function ClientCaregiverDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <PageTransition>
      <Suspense fallback={<PortalCaregiverDetailFallback />}>
        <ClientCaregiverDetailResolved params={params} />
      </Suspense>
    </PageTransition>
  );
}
