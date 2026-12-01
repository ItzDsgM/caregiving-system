import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageTransition } from '@/components/motion';
import { CaregiversDirectoryView } from '@/components/public/CaregiversDirectoryView';

export const metadata: Metadata = {
  title: 'Encontrar Cuidadores | Portal Cliente',
  description:
    'Explora y filtra cuidadores verificados dentro de tu panel de familia y envía solicitudes de contacto directo.',
};

function PortalDirectoryFallback() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-64 motion-safe:animate-pulse rounded bg-slate-200" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="hidden h-96 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white lg:block" />
        <div className="cc-subgrid-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-72 motion-safe:animate-pulse rounded-[12px] border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ClientCaregiversDirectoryPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PortalDirectoryFallback />}>
        <CaregiversDirectoryView mode="portal" basePath="/client/caregivers" />
      </Suspense>
    </PageTransition>
  );
}
