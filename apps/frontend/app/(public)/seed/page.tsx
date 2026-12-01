import React, { Suspense } from "react";
import type { Metadata } from "next";
import { PageTransition } from "@/components/motion";
import { DatabaseSeedView } from "@/components/public/DatabaseSeedView";

export const metadata: Metadata = {
  title: "Inicializar Base de Datos (Seed)",
  description:
    "Verifica automáticamente si la base de datos de CareConnect ya fue poblada y ejecuta el seed inicial de forma idempotente sin requerir permisos de administrador.",
};

function SeedPageFallback() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-80 motion-safe:animate-pulse rounded-[16px] border border-slate-200 bg-white" />
    </div>
  );
}

export default function PublicSeedPage() {
  return (
    <PageTransition>
      <Suspense fallback={<SeedPageFallback />}>
        <DatabaseSeedView />
      </Suspense>
    </PageTransition>
  );
}
