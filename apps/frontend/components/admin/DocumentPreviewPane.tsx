'use client';

import React, { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  FileWarning,
  Loader2,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/ToastRegion';
import { adminApi, ApiError } from '@/lib/api';
import { DOCUMENT_TYPE_LABELS } from '@/lib/constants';
import {
  formatDate,
  isImageDocumentUrl,
  isPdfDocumentUrl,
} from '@/lib/format';
import type { DocumentType } from '@/lib/types';

export interface PreviewableDocument {
  id: string;
  documentType: DocumentType;
  fileUrl: string;
  originalName?: string | null;
  mimeType?: string | null;
  createdAt: string;
}

export interface DocumentPreviewPaneProps {
  doc: PreviewableDocument;
  caregiverName: string;
}

type PreviewStatus = 'loading' | 'ready' | 'unavailable';

function extractFallbackName(doc: PreviewableDocument): string {
  if (doc.originalName?.trim()) return doc.originalName.trim();
  const parts = doc.fileUrl.split('/').filter(Boolean);
  return parts[parts.length - 1] || `documento-${doc.id}`;
}

function detectFileKind(
  contentType: string,
  doc: PreviewableDocument,
): 'image' | 'pdf' | 'other' {
  const mime = (contentType || doc.mimeType || '').toLowerCase();
  if (mime.includes('pdf')) return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (isPdfDocumentUrl(doc.originalName) || isPdfDocumentUrl(doc.fileUrl)) {
    return 'pdf';
  }
  if (isImageDocumentUrl(doc.originalName) || isImageDocumentUrl(doc.fileUrl)) {
    return 'image';
  }
  return 'other';
}

function DocumentPreviewInner({
  doc,
  caregiverName,
  onRetry,
}: Readonly<{
  doc: PreviewableDocument;
  caregiverName: string;
  onRetry: () => void;
}>) {
  const toast = useToast();
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);

  const [status, setStatus] = useState<PreviewStatus>('loading');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [fileKind, setFileKind] = useState<'image' | 'pdf' | 'other'>('other');
  const [errorReason, setErrorReason] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    adminApi
      .fetchDocumentBlob(doc.id, extractFallbackName(doc))
      .then(({ blob, contentType }) => {
        if (!active) return;
        const kind = detectFileKind(contentType, doc);
        setFileKind(kind);
        if (kind === 'other') {
          setStatus('unavailable');
          setErrorReason('El archivo requiere descarga para visualizarse.');
          return;
        }
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setStatus('ready');
        setErrorReason(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStatus('unavailable');
        setErrorReason(
          err instanceof ApiError
            ? err.message
            : 'No pudimos obtener el archivo desde el servidor.',
        );
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [doc]);

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const filename = await adminApi.downloadDocument(
        doc.id,
        extractFallbackName(doc),
      );
      toast.success('Documento descargado', `Se descargó ${filename}.`);
    } catch (err: unknown) {
      toast.apiError(err, 'No pudimos descargar el documento.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleZoomOut = () => setZoom((z) => Math.max(50, z - 25));
  const handleZoomReset = () => setZoom(100);
  const handleZoomIn = () => setZoom((z) => Math.min(250, z + 25));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  const docTypeLabel =
    DOCUMENT_TYPE_LABELS[doc.documentType] ?? doc.documentType;
  const displayFilename = extractFallbackName(doc);

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-[12px] border border-slate-200 bg-slate-50">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleZoomOut}
            disabled={zoom <= 50 || status !== 'ready'}
            aria-label="Alejar documento"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <button
            type="button"
            onClick={handleZoomReset}
            disabled={status !== 'ready'}
            className="inline-flex h-8 min-w-[54px] items-center justify-center rounded-[8px] border border-slate-200 bg-white px-2 font-mono text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 tabular-nums cursor-pointer"
            title="Restablecer zoom al 100%"
          >
            {zoom}%
          </button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleZoomIn}
            disabled={zoom >= 250 || status !== 'ready'}
            aria-label="Acercar documento"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleRotate}
            disabled={status !== 'ready'}
            aria-label="Rotar documento 90 grados"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden font-mono text-xs sm:inline tabular-nums">
              {rotation}°
            </span>
          </Button>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={isDownloading}
          loadingText="Descargando..."
          onClick={handleDownload}
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden />}
        >
          Descargar documento
        </Button>
      </div>

      {/* Canvas */}
      <div className="relative flex min-h-[240px] flex-1 items-center justify-center overflow-auto p-4">
        {status === 'loading' ? (
          <div className="flex items-center gap-2 rounded-[8px] border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 shadow-2xs">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" aria-hidden />
            <span>Cargando vista previa segura...</span>
          </div>
        ) : null}

        {fileKind === 'image' && blobUrl && status === 'ready' ? (
          <div
            className="flex items-center justify-center transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{
              translate: '0px',
              scale: zoom / 100,
              rotate: `${rotation}deg`,
              transformOrigin: 'center center',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Authenticated object URL blob preview */}
            <img
              src={blobUrl}
              alt={`${docTypeLabel} de ${caregiverName}`}
              onError={() => setStatus('unavailable')}
              className="max-h-[420px] max-w-full rounded-[8px] border border-slate-200 bg-white object-contain shadow-xs"
            />
          </div>
        ) : null}

        {fileKind === 'pdf' && blobUrl && status === 'ready' ? (
          <div
            className="h-full min-h-[320px] w-full overflow-hidden rounded-[8px] border border-slate-200 bg-white transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{
              translate: '0px',
              scale: zoom / 100,
              rotate: `${rotation}deg`,
              transformOrigin: 'center center',
            }}
          >
            <iframe
              src={blobUrl}
              title={`${docTypeLabel} - Vista PDF`}
              className="h-full min-h-[320px] w-full border-0"
            />
          </div>
        ) : null}

        {status === 'unavailable' ? (
          <div className="w-full max-w-md rounded-[12px] border border-slate-200 bg-white p-5 text-left shadow-xs">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <FileWarning className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-slate-900">
                  Vista previa directa no disponible
                </h4>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {errorReason ||
                    'El archivo no pudo renderizarse en el navegador. Puedes descargarlo directamente para verificarlo.'}
                </p>
              </div>
            </div>

            <dl className="mt-4 space-y-2 rounded-[8px] border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-slate-500">Tipo documental</dt>
                <dd className="font-semibold text-slate-900">{docTypeLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-slate-500">Archivo</dt>
                <dd className="max-w-[230px] truncate font-mono text-[11px] text-slate-700">
                  {displayFilename}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-slate-500">ID Documento</dt>
                <dd className="max-w-[230px] truncate font-mono text-[11px] text-slate-700 tabular-nums">
                  {doc.id}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-slate-500">Fecha de carga</dt>
                <dd className="font-mono text-[11px] text-slate-700 tabular-nums">
                  {formatDate(doc.createdAt, true)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRetry}
              >
                Reintentar vista
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={isDownloading}
                loadingText="Descargando..."
                onClick={handleDownload}
                leftIcon={<FileText className="h-3.5 w-3.5" aria-hidden />}
              >
                Descargar archivo
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Interactive authenticated document viewer with Zoom/Rotation controls and JWT blob download.
 */
export function DocumentPreviewPane({
  doc,
  caregiverName,
}: Readonly<DocumentPreviewPaneProps>) {
  const [retrySeed, setRetrySeed] = useState(0);

  return (
    <DocumentPreviewInner
      key={`${doc.id}-${retrySeed}`}
      doc={doc}
      caregiverName={caregiverName}
      onRetry={() => setRetrySeed((prev) => prev + 1)}
    />
  );
}
