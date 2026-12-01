"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { API_BASE_URL, ApiError, seedApi } from "@/lib/api";
import type { PublicSeedResponse } from "@/lib/types";

interface DemoAccount {
  roleLabel: string;
  name: string;
  email: string;
  password: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    roleLabel: "Administrador",
    name: "System Admin",
    email: "admin@careconnect.com",
    password: "AdminSecret123!",
  },
  {
    roleLabel: "Cuidadora (Verificada)",
    name: "María Gómez",
    email: "maria.gomez@careconnect.com",
    password: "Password123!",
  },
  {
    roleLabel: "Cuidador (Pendiente KYC)",
    name: "Carlos Ruiz",
    email: "carlos.ruiz@careconnect.com",
    password: "Password123!",
  },
  {
    roleLabel: "Cliente",
    name: "Juan Pérez",
    email: "juan.perez@careconnect.com",
    password: "Password123!",
  },
  {
    roleLabel: "Cliente",
    name: "Ana Morales",
    email: "ana.morales@careconnect.com",
    password: "Password123!",
  },
];

function formatExecutedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

export function DatabaseSeedView() {
  const [result, setResult] = useState<PublicSeedResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyAnnouncement, setCopyAnnouncement] = useState<string>("");

  const hasAutoRunRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const lastCopyMsgRef = useRef<string>("");

  const directSeedUrl = `${API_BASE_URL.replace(/\/+$/, "")}/seed`;

  const triggerSeedCheck = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await seedApi.runIfNotExecuted();
      setResult(response);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "No se pudo verificar ni poblar la base de datos.";
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasAutoRunRef.current) return;
    hasAutoRunRef.current = true;
    void triggerSeedCheck();
  }, [triggerSeedCheck]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (id: string, text: string, label: string) => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }

    setCopiedId(ok ? id : null);
    let announcement = ok ? `${label} copiado` : `No se pudo copiar ${label}`;
    if (announcement === lastCopyMsgRef.current) {
      announcement += "\u00A0";
    }
    lastCopyMsgRef.current = announcement;
    setCopyAnnouncement(announcement);

    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
      setCopyAnnouncement("");
    }, 2000);
  };

  const countMetrics = result
    ? [
        { label: "Usuarios totales", value: result.counts.users },
        { label: "Cuidadores", value: result.counts.caregivers },
        { label: "Clientes", value: result.counts.clients },
        { label: "Ofertas de trabajo", value: result.counts.jobOffers },
        { label: "Postulaciones", value: result.counts.applications },
        { label: "Solicitudes de contacto", value: result.counts.contactRequests },
        { label: "Reseñas verificadas", value: result.counts.reviews },
      ]
    : [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-[16px] border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-teal-50 text-teal-700 ring-1 ring-teal-200">
              <Database className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Inicialización Idempotente de Base de Datos (Neon / PostgreSQL)
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                Verificación y Poblamiento Automático
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Al abrir esta URL se verifica primero si la base de datos ya fue poblada. Si aún no
                se ha ejecutado, se insertan los datos iniciales una sola vez sin requerir rol de
                administrador.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void triggerSeedCheck()}
            disabled={isLoading}
            className="cc-pressable inline-flex min-h-10 items-center justify-center gap-2 rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "motion-safe:animate-spin" : ""}`}
              aria-hidden
            />
            <span>Volver a verificar</span>
          </button>
        </div>

        {/* Loading state using progressbar (not live-region spam) */}
        {isLoading && (
          <div
            role="progressbar"
            aria-label="Verificando y poblando base de datos"
            aria-busy="true"
            className="mt-6 rounded-[12px] border border-teal-100 bg-teal-50/60 p-5"
          >
            <div className="flex items-center gap-3 text-sm font-medium text-teal-900">
              <RefreshCw className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden />
              <span>Consultando estado de ejecución en la base de datos...</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-[10px] border border-slate-200 bg-white motion-safe:animate-pulse"
                />
              ))}
            </div>
          </div>
        )}

        {/* Error state */}
        {!isLoading && errorMessage && (
          <div
            role="alert"
            className="mt-6 rounded-[12px] border border-rose-200 bg-rose-50 p-5 text-rose-900"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden />
              <div>
                <h2 className="text-sm font-semibold">Error al conectar con el endpoint de seed</h2>
                <p className="mt-1 text-sm text-rose-800">{errorMessage}</p>
              </div>
            </div>
          </div>
        )}

        {/* Success / Already executed status */}
        {!isLoading && result && (
          <div className="mt-6 space-y-6">
            <div
              role="status"
              className={`rounded-[12px] border p-5 ${
                result.executed
                  ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                  : "border-slate-200 bg-slate-50 text-slate-900"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {result.executed ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <ShieldCheck className="h-5 w-5 shrink-0 text-teal-700" aria-hidden />
                  )}
                  <h2 className="text-base font-bold">
                    {result.executed
                      ? "Base de datos poblada exitosamente por primera vez"
                      : "El seed ya había sido ejecutado previamente"}
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                    result.executed
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-teal-100 text-teal-800"
                  }`}
                >
                  {result.executed ? "Ejecutado ahora" : "Ya ejecutado (sin cambios)"}
                </span>
              </div>

              <p className="mt-2 text-sm text-slate-700">{result.message}</p>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-medium text-slate-500">Clave de verificación</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">{result.seedKey}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Fecha de ejecución registrada</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
                    {formatExecutedAt(result.executedAt)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Live entity counts */}
            <section>
              <h2 className="text-sm font-semibold text-slate-900">
                Registros actuales en la base de datos
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {countMetrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-[10px] border border-slate-200 bg-[#f8fafc] p-3.5"
                  >
                    <p className="text-xs font-medium text-slate-500">{metric.label}</p>
                    <p className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Direct API URL */}
        <section className="mt-6 rounded-[12px] border border-slate-200 bg-[#f8fafc] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              URL directa del API (Backend)
            </h2>
            <span className="text-xs font-mono text-emerald-700">GET público · Sin autenticación</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-[8px] border border-slate-200 bg-white px-3 py-2">
            <code className="overflow-x-auto text-xs font-mono text-slate-800">{directSeedUrl}</code>
            <button
              type="button"
              onClick={() => void handleCopy("direct-url", directSeedUrl, "URL directa del seed")}
              aria-label="Copiar URL directa del seed"
              className="inline-flex min-h-7 min-w-7 shrink-0 items-center justify-center rounded-[6px] border border-slate-200 px-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
            >
              {copiedId === "direct-url" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          </div>
        </section>

        {/* Demo Credentials */}
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-slate-900">Cuentas iniciales disponibles</h2>
          <div className="mt-3 overflow-x-auto rounded-[12px] border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">
                Credenciales de prueba generadas por el seed inicial de CareConnect
              </caption>
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-2.5">
                    Rol
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Correo
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Contraseña
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {DEMO_ACCOUNTS.map((account) => (
                  <tr key={account.email} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800">
                      {account.roleLabel}
                      <span className="block font-normal text-slate-500">{account.name}</span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs text-slate-900">{account.email}</code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(`email-${account.email}`, account.email, account.email)
                          }
                          aria-label={`Copiar correo ${account.email}`}
                          className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-[6px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
                        >
                          {copiedId === `email-${account.email}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs text-slate-700">{account.password}</code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(
                              `pass-${account.email}`,
                              account.password,
                              `Contraseña de ${account.name}`,
                            )
                          }
                          aria-label={`Copiar contraseña de ${account.name}`}
                          className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-[6px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
                        >
                          {copiedId === `pass-${account.email}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span role="status" className="sr-only">
            {copyAnnouncement}
          </span>
        </section>

        {/* Navigation shortcuts */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-6">
          <Link
            href="/login"
            transitionTypes={["nav-forward"]}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[8px] bg-teal-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-teal-700"
          >
            Ir a Iniciar Sesión
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            href="/caregivers"
            transitionTypes={["nav-forward"]}
            className="inline-flex h-10 items-center justify-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Ver Directorio de Cuidadores
          </Link>
          <Link
            href="/job-offers"
            transitionTypes={["nav-forward"]}
            className="inline-flex h-10 items-center justify-center rounded-[8px] border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Ver Ofertas Abiertas
          </Link>
        </div>
      </div>
    </div>
  );
}
