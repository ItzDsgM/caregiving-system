'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { DocumentPreviewPane } from '@/components/admin/DocumentPreviewPane';
import { BadgeVerified } from '@/components/ui/BadgeVerified';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastRegion';
import { adminApi, ApiError } from '@/lib/api';
import {
  DOCUMENT_TYPE_LABELS,
  PROFILE_VERIFICATION_STATUS_LABELS,
} from '@/lib/constants';
import { formatDate, formatFullName } from '@/lib/format';
import type {
  AdminVerificationDocument,
  AdminVerificationRequest,
  ProfileVerificationStatus,
} from '@/lib/types';

type VerificationFilter = 'ALL' | ProfileVerificationStatus;

const STATUS_SORT_PRIORITY: Record<ProfileVerificationStatus, number> = {
  PENDING: 0,
  REJECTED: 1,
  UNVERIFIED: 2,
  APPROVED: 3,
};

function DocumentsQueueSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-9.5rem)] lg:grid-cols-12 motion-safe:animate-pulse"
      aria-busy="true"
    >
      <div className="h-[420px] rounded-[12px] border border-slate-200 bg-white lg:col-span-5 lg:h-full" />
      <div className="h-[520px] rounded-[12px] border border-slate-200 bg-white lg:col-span-7 lg:h-full" />
    </div>
  );
}

function getDocumentDisplayName(doc: AdminVerificationDocument): string {
  if (doc.originalName?.trim()) return doc.originalName.trim();
  const parts = doc.fileUrl.split('/').filter(Boolean);
  return parts[parts.length - 1] || `documento-${doc.id}`;
}

function renderRequestBadge(req: AdminVerificationRequest) {
  if (req.isDocumentVerified || req.verificationStatus === 'APPROVED') {
    return (
      <BadgeVerified
        verified={true}
        label={PROFILE_VERIFICATION_STATUS_LABELS.APPROVED}
      />
    );
  }
  if (req.verificationStatus === 'REJECTED') {
    return (
      <BadgeVerified
        status="REJECTED"
        label={PROFILE_VERIFICATION_STATUS_LABELS.REJECTED}
      />
    );
  }
  return (
    <BadgeVerified
      status="PENDING"
      label={
        PROFILE_VERIFICATION_STATUS_LABELS[req.verificationStatus] ??
        'En revisión'
      }
    />
  );
}

/**
 * Caregiver Document Verification Review Console for the Admin.
 * Lists caregiver verification requests, allows authenticated document download & preview,
 * and submits Permitir (APPROVED) or No permitir (REJECTED) decisions.
 */
export function AdminDocumentsView() {
  const toast = useToast();
  const notesInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [requests, setRequests] = useState<AdminVerificationRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VerificationFilter>('ALL');
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  const [adminNotes, setAdminNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState<
    'APPROVED' | 'REJECTED' | null
  >(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  const fetchVerifications = useCallback(async () => {
    const list = await adminApi.getVerifications('ALL');
    return Array.isArray(list) ? list : [];
  }, []);

  const syncSelection = useCallback((list: AdminVerificationRequest[]) => {
    setActiveProfileId((prev) => {
      const nextProfile =
        prev && list.some((r) => r.caregiverProfileId === prev)
          ? list.find((r) => r.caregiverProfileId === prev)!
          : (list[0] ?? null);
      if (!nextProfile) {
        setActiveDocId(null);
        return null;
      }
      setActiveDocId((prevDoc) =>
        prevDoc && nextProfile.documents.some((d) => d.id === prevDoc)
          ? prevDoc
          : (nextProfile.documents[0]?.id ?? null),
      );
      return nextProfile.caregiverProfileId;
    });
  }, []);

  useEffect(() => {
    let active = true;

    fetchVerifications()
      .then((list) => {
        if (!active) return;
        const sorted = [...list].sort(
          (a, b) =>
            (STATUS_SORT_PRIORITY[a.verificationStatus] ?? 9) -
            (STATUS_SORT_PRIORITY[b.verificationStatus] ?? 9),
        );
        setRequests(sorted);
        syncSelection(sorted);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'No pudimos cargar las solicitudes de verificación documental.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchVerifications, syncSelection]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setLoadError(null);
    try {
      const list = await fetchVerifications();
      const sorted = [...list].sort(
        (a, b) =>
          (STATUS_SORT_PRIORITY[a.verificationStatus] ?? 9) -
          (STATUS_SORT_PRIORITY[b.verificationStatus] ?? 9),
      );
      setRequests(sorted);
      syncSelection(sorted);
    } catch (err: unknown) {
      toast.apiError(err, 'No pudimos actualizar las solicitudes.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const statusCounts = useMemo(() => {
    const counts = { ALL: requests.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const req of requests) {
      if (req.verificationStatus === 'PENDING') counts.PENDING += 1;
      else if (req.verificationStatus === 'APPROVED' || req.isDocumentVerified)
        counts.APPROVED += 1;
      else if (req.verificationStatus === 'REJECTED') counts.REJECTED += 1;
    }
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'ALL') {
        const effectiveStatus: ProfileVerificationStatus =
          req.isDocumentVerified ? 'APPROVED' : req.verificationStatus;
        if (effectiveStatus !== statusFilter) return false;
      }
      if (!q) return true;
      const fullName = formatFullName(
        req.caregiver.firstName,
        req.caregiver.lastName,
      ).toLowerCase();
      const email = (req.caregiver.email || '').toLowerCase();
      const city = (req.caregiver.city || '').toLowerCase();
      return (
        fullName.includes(q) ||
        email.includes(q) ||
        city.includes(q) ||
        req.caregiverProfileId.toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter]);

  const activeRequest = useMemo(() => {
    if (filteredRequests.length === 0) {
      return (
        requests.find((r) => r.caregiverProfileId === activeProfileId) ?? null
      );
    }
    return (
      filteredRequests.find((r) => r.caregiverProfileId === activeProfileId) ??
      filteredRequests[0] ??
      null
    );
  }, [requests, filteredRequests, activeProfileId]);

  const activeDoc = useMemo(() => {
    if (!activeRequest || activeRequest.documents.length === 0) return null;
    return (
      activeRequest.documents.find((d) => d.id === activeDocId) ??
      activeRequest.documents[0] ??
      null
    );
  }, [activeRequest, activeDocId]);

  const handleSelectRequest = (req: AdminVerificationRequest) => {
    setActiveProfileId(req.caregiverProfileId);
    setActiveDocId(req.documents[0]?.id ?? null);
    setAdminNotes('');
    setActionError(null);
  };

  const handleDownloadDocument = async (doc: AdminVerificationDocument) => {
    if (downloadingDocId) return;
    setDownloadingDocId(doc.id);
    try {
      const filename = await adminApi.downloadDocument(
        doc.id,
        getDocumentDisplayName(doc),
      );
      toast.success('Documento descargado', `Se descargó ${filename}.`);
    } catch (err: unknown) {
      toast.apiError(err, 'No pudimos descargar el documento.');
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!activeRequest || isSubmittingDecision) return;
    setActionError(null);

    if (adminNotes.length > 500) {
      setActionError('Las notas no pueden exceder 500 caracteres.');
      notesInputRef.current?.focus();
      return;
    }

    const trimmed = adminNotes.trim();
    setIsSubmittingDecision(decision);
    try {
      const updated = await adminApi.reviewVerification(
        activeRequest.caregiverProfileId,
        {
          status: decision,
          ...(trimmed ? { adminNotes: trimmed } : {}),
        },
      );

      setRequests((prev) =>
        prev.map((item) =>
          item.caregiverProfileId === updated.caregiverProfileId
            ? updated
            : item,
        ),
      );
      setAdminNotes('');

      const caregiverName = formatFullName(
        activeRequest.caregiver.firstName,
        activeRequest.caregiver.lastName,
      );

      if (decision === 'APPROVED') {
        toast.success(
          'Verificación permitida',
          `${caregiverName} ahora cuenta con verificación aprobada.`,
        );
      } else {
        toast.info(
          'Verificación no permitida',
          `Se notificó a ${caregiverName} para que revise y vuelva a subir sus documentos.`,
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'No pudimos registrar la decisión de verificación.';
      setActionError(msg);
      toast.apiError(err, msg);
    } finally {
      setIsSubmittingDecision(null);
    }
  };

  if (isLoading) {
    return <DocumentsQueueSkeleton />;
  }

  if (loadError && requests.length === 0) {
    return (
      <EmptyState
        icon={<AlertCircle className="h-6 w-6 text-rose-600" aria-hidden />}
        title="No pudimos cargar las verificaciones"
        description={loadError}
        action={
          <Button onClick={handleRefresh} loading={isRefreshing}>
            Reintentar
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Verificación Documental de Cuidadores
          </h1>
          <p className="text-xs text-slate-600 sm:text-sm">
            Revisa y descarga los documentos subidos por cada cuidador para
            permitir o no permitir la verificación de su cuenta.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-mono text-xs font-semibold text-amber-800 tabular-nums">
            {statusCounts.PENDING} pendiente
            {statusCounts.PENDING === 1 ? '' : 's'}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            loading={isRefreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden />}
          >
            Actualizar
          </Button>
        </div>
      </div>

      {/* Master-Detail Split */}
      {requests.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-6 w-6 text-emerald-600" aria-hidden />}
          title="No hay solicitudes de verificación documental"
          description="Cuando un cuidador cargue documentos de verificación aparecerá aquí."
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={handleRefresh}
              loading={isRefreshing}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden />}
            >
              Verificar nuevos envíos
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-11.5rem)] lg:min-h-[600px] lg:grid-cols-12">
          {/* Left Panel: Caregiver Requests */}
          <section
            aria-label="Solicitudes de cuidadores"
            className="flex min-h-[380px] flex-col overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-2xs lg:col-span-5 lg:min-h-0"
          >
            <div className="space-y-2.5 border-b border-slate-200 p-3.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar cuidador por nombre, correo o ciudad..."
                  aria-label="Buscar solicitudes de verificación"
                  className="h-9 w-full rounded-[8px] border border-slate-200 bg-slate-50 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'ALL', label: `Todas (${statusCounts.ALL})` },
                    {
                      key: 'PENDING',
                      label: `Pendientes (${statusCounts.PENDING})`,
                    },
                    {
                      key: 'REJECTED',
                      label: `No aprobadas (${statusCounts.REJECTED})`,
                    },
                    {
                      key: 'APPROVED',
                      label: `Verificadas (${statusCounts.APPROVED})`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-600 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
              {filteredRequests.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Ninguna solicitud coincide con el filtro actual.
                </div>
              ) : (
                filteredRequests.map((req) => {
                  const isActive =
                    activeRequest?.caregiverProfileId === req.caregiverProfileId;
                  const caregiverName = formatFullName(
                    req.caregiver.firstName,
                    req.caregiver.lastName,
                  );

                  return (
                    <button
                      key={req.caregiverProfileId}
                      type="button"
                      onClick={() => handleSelectRequest(req)}
                      className={`w-full px-3.5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none ${
                        isActive
                          ? 'border-l-[3px] border-l-teal-600 bg-teal-50/50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {caregiverName}
                        </span>
                        {renderRequestBadge(req)}
                      </div>

                      <p className="mt-1 truncate text-xs text-slate-600">
                        {req.caregiver.email}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden />
                          {req.caregiver.city || 'Sin ciudad'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <FileText className="h-3 w-3" aria-hidden />
                          {req.documents.length}{' '}
                          {req.documents.length === 1
                            ? 'documento'
                            : 'documentos'}
                        </span>
                        {!req.caregiver.isActive ? (
                          <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            Vetado
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Right Panel: Caregiver Details, Uploaded Documents, Preview & Decision */}
          <section
            aria-label="Detalle de verificación"
            className="flex min-h-[560px] flex-col overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-2xs lg:col-span-7 lg:min-h-0"
          >
            {activeRequest ? (
              <>
                {/* Caregiver Header */}
                <div className="space-y-3 border-b border-slate-200 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                          {formatFullName(
                            activeRequest.caregiver.firstName,
                            activeRequest.caregiver.lastName,
                          )}
                        </h2>
                        {renderRequestBadge(activeRequest)}
                        {!activeRequest.caregiver.isActive ? (
                          <StatusBadge
                            status="INACTIVE"
                            domain="account"
                            label="Vetado"
                          />
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                          {activeRequest.caregiver.email}
                        </span>
                        {activeRequest.caregiver.phone ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                            {activeRequest.caregiver.phone}
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                          {activeRequest.caregiver.city || 'Ciudad no especificada'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {activeRequest.verificationStatus === 'REJECTED' &&
                  activeRequest.verificationMessage ? (
                    <div className="rounded-[8px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                      <span className="font-semibold">
                        Último mensaje enviado al cuidador:{' '}
                      </span>
                      {activeRequest.verificationMessage}
                    </div>
                  ) : null}

                  {/* Uploaded Documents List with Authenticated Download */}
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-700">
                      Documentos subidos ({activeRequest.documents.length})
                    </p>
                    {activeRequest.documents.length === 0 ? (
                      <p className="rounded-[8px] border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                        Este cuidador aún no tiene documentos cargados.
                      </p>
                    ) : (
                      <ul className="max-h-36 divide-y divide-slate-200 overflow-y-auto rounded-[8px] border border-slate-200 bg-slate-50/70">
                        {activeRequest.documents.map((doc) => {
                          const isDocSelected = activeDoc?.id === doc.id;
                          const docName = getDocumentDisplayName(doc);
                          const typeLabel =
                            DOCUMENT_TYPE_LABELS[doc.documentType] ??
                            doc.documentType;

                          return (
                            <li
                              key={doc.id}
                              className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs ${
                                isDocSelected ? 'bg-teal-50/70' : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {typeLabel}
                                  </span>
                                  <StatusBadge
                                    status={doc.verificationStatus}
                                    domain="verification"
                                  />
                                </div>
                                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
                                  {docName} · {formatDate(doc.createdAt, true)}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant={isDocSelected ? 'primary' : 'secondary'}
                                  size="sm"
                                  onClick={() => setActiveDocId(doc.id)}
                                  leftIcon={
                                    <Eye className="h-3.5 w-3.5" aria-hidden />
                                  }
                                >
                                  {isDocSelected ? 'Viendo' : 'Ver'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  loading={downloadingDocId === doc.id}
                                  loadingText="Descargando..."
                                  onClick={() => handleDownloadDocument(doc)}
                                  leftIcon={
                                    <Download
                                      className="h-3.5 w-3.5"
                                      aria-hidden
                                    />
                                  }
                                >
                                  Descargar
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Preview Canvas */}
                <div className="flex flex-1 flex-col overflow-hidden p-4">
                  {activeDoc ? (
                    <DocumentPreviewPane
                      doc={activeDoc}
                      caregiverName={formatFullName(
                        activeRequest.caregiver.firstName,
                        activeRequest.caregiver.lastName,
                      )}
                    />
                  ) : (
                    <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-slate-200 bg-slate-50 p-6">
                      <EmptyState
                        compact
                        title="Sin documentos para previsualizar"
                        description="El cuidador todavía no ha subido archivos."
                      />
                    </div>
                  )}
                </div>

                {/* Decision Footer: Permitir / No permitir */}
                <div className="border-t border-slate-200 bg-slate-50/80 px-5 py-4">
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="verification-admin-notes"
                          className="text-xs font-semibold text-slate-800"
                        >
                          Observaciones o motivo{' '}
                          <span className="font-normal text-slate-500">
                            (opcional · se incluirá si decides No permitir)
                          </span>
                        </label>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            adminNotes.length > 500
                              ? 'font-semibold text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {adminNotes.length}/500
                        </span>
                      </div>

                      <textarea
                        ref={notesInputRef}
                        id="verification-admin-notes"
                        rows={2}
                        maxLength={520}
                        value={adminNotes}
                        onChange={(e) => {
                          setAdminNotes(e.target.value);
                          if (actionError) setActionError(null);
                        }}
                        placeholder="Ej: Documento vencido o imagen borrosa, por favor vuelve a subir una copia legible."
                        className="mt-1.5 w-full rounded-[8px] border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                      />

                      {actionError ? (
                        <p
                          role="alert"
                          className="mt-1 text-xs font-medium text-rose-600"
                        >
                          {actionError}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
                        <ShieldAlert
                          className="h-3.5 w-3.5 shrink-0 text-amber-600"
                          aria-hidden
                        />
                        <span>
                          &ldquo;Permitir&rdquo; verifica al cuidador y oculta la
                          carga de documentos. &ldquo;No permitir&rdquo; le
                          solicita volver a subirlos.
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="danger-outline"
                          disabled={isSubmittingDecision !== null}
                          loading={isSubmittingDecision === 'REJECTED'}
                          loadingText="Denegando..."
                          onClick={() => handleDecision('REJECTED')}
                          leftIcon={<XCircle className="h-4 w-4" aria-hidden />}
                        >
                          No permitir
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={
                            isSubmittingDecision !== null ||
                            activeRequest.isDocumentVerified
                          }
                          loading={isSubmittingDecision === 'APPROVED'}
                          loadingText="Permitiendo..."
                          onClick={() => handleDecision('APPROVED')}
                          leftIcon={
                            <CheckCircle2 className="h-4 w-4" aria-hidden />
                          }
                        >
                          {activeRequest.isDocumentVerified
                            ? 'Verificado'
                            : 'Permitir'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  compact
                  title="Selecciona un cuidador"
                  description="Elige una solicitud de la columna izquierda para revisar y descargar sus documentos."
                />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
