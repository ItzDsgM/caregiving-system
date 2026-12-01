'use client';

import React, { useEffect, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import { prefersReducedMotion } from '@/lib/motion';

export interface AuthDynamicPhrasesProps {
  pathname: string;
  variant: 'sidebar' | 'compact';
}

interface DynamicPhraseItem {
  tag: string;
  phrase: string;
  word: string;
}

interface RoutePhraseSet {
  lead: string;
  items: DynamicPhraseItem[];
}

function getRoutePhraseSet(pathname: string): RoutePhraseSet {
  if (pathname.startsWith('/register/caregiver')) {
    return {
      lead: 'Impulsa tu perfil con',
      items: [
        {
          word: 'insignia verificada',
          tag: 'Confianza verificada',
          phrase:
            'Destaca en el catálogo público tras aprobar tu cédula y antecedentes judiciales.',
        },
        {
          word: 'tarifas transparentes',
          tag: 'Autonomía profesional',
          phrase:
            'Define tus tarifas en COP por hora o turno y recibe solicitudes sin intermediarios.',
        },
        {
          word: 'horarios flexibles',
          tag: 'Control de agenda',
          phrase:
            'Organiza tu disponibilidad semanal por jornadas de mañana, tarde y noche.',
        },
        {
          word: 'privacidad garantizada',
          tag: 'Contacto protegido',
          phrase:
            'Tu número de teléfono y correo solo se desbloquean cuando aceptas una oferta.',
        },
      ],
    };
  }

  if (pathname.startsWith('/register/client')) {
    return {
      lead: 'Acompañamiento ideal en',
      items: [
        {
          word: 'adultos mayores',
          tag: 'Seguridad familiar',
          phrase:
            'Cada cuidador verificado pasa por revisión documental antes de recibir la insignia.',
        },
        {
          word: 'cuidado infantil',
          tag: 'Búsqueda a medida',
          phrase:
            'Publica tu requerimiento con días, turnos (M/T/N) y presupuesto claro en COP.',
        },
        {
          word: 'apoyo especializado',
          tag: 'Talento evaluado',
          phrase:
            'Consulta reseñas reales de otras familias y experiencia comprobada por especialidad.',
        },
        {
          word: 'tranquilidad en casa',
          tag: 'Contacto protegido',
          phrase:
            'Tus datos de contacto permanecen ocultos hasta que confirmes al profesional.',
        },
      ],
    };
  }

  return {
    lead: 'Una red pensada para',
    items: [
      {
        word: 'cuidado verificado',
        tag: 'Red verificada',
        phrase:
          'Conectamos familias y cuidadores con revisión de identidad y antecedentes judiciales.',
      },
      {
        word: 'atención humana',
        tag: 'Transparencia operativa',
        phrase:
          'Tarifas claras en COP, disponibilidad por turnos y reseñas de servicios reales.',
      },
      {
        word: 'contacto protegido',
        tag: 'Privacidad mutua',
        phrase:
          'Teléfono, correo y WhatsApp permanecen resguardados hasta aceptar la solicitud.',
      },
      {
        word: 'seguridad de cuenta',
        tag: 'Respaldo continuo',
        phrase:
          'Acceso cifrado y soporte integrado para verificación en dos pasos (2FA).',
      },
    ],
  };
}

export function AuthDynamicPhrases({
  pathname,
  variant,
}: Readonly<AuthDynamicPhrasesProps>) {
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setActiveIndex(0);
  }

  const phraseSet = getRoutePhraseSet(pathname);
  const total = phraseSet.items.length;
  const safeIndex = activeIndex % total;
  const current = phraseSet.items[safeIndex];

  useEffect(() => {
    if (isPaused || prefersReducedMotion()) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 4200);

    return () => window.clearInterval(intervalId);
  }, [isPaused, total]);

  if (variant === 'compact') {
    return (
      <div className="rounded-[10px] border border-teal-200/80 bg-teal-50/75 px-3.5 py-2.5 text-xs text-teal-950">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-teal-800">
            {phraseSet.lead}{' '}
            <span
              key={`${pathname}-word-${safeIndex}`}
              className="cc-phrase-stage inline-block font-bold text-teal-700"
            >
              {current.word}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            aria-label={
              isPaused
                ? 'Reanudar rotación de frases'
                : 'Pausar rotación de frases'
            }
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-teal-700 transition-colors hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
          >
            {isPaused ? (
              <Play className="h-3 w-3" aria-hidden />
            ) : (
              <Pause className="h-3 w-3" aria-hidden />
            )}
          </button>
        </div>
        <p
          key={`${pathname}-phrase-${safeIndex}`}
          className="cc-phrase-stage mt-1 text-[11px] leading-4 text-slate-600"
        >
          {current.phrase}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center gap-2 text-sm text-teal-100">
        <span className="inline-flex items-center gap-1.5 text-teal-200">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{phraseSet.lead}</span>
        </span>
        <span
          key={`${pathname}-badge-${safeIndex}`}
          className="cc-phrase-stage inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white ring-1 ring-white/25"
        >
          {current.word}
        </span>
      </div>

      <div className="rounded-[12px] border border-white/15 bg-white/10 p-4 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-2">
          <span
            key={`${pathname}-tag-${safeIndex}`}
            className="cc-phrase-stage text-[11px] font-semibold uppercase tracking-wider text-emerald-200"
          >
            {current.tag}
          </span>
          <button
            type="button"
            onClick={() => setIsPaused((prev) => !prev)}
            aria-label={
              isPaused
                ? 'Reanudar rotación de frases'
                : 'Pausar rotación de frases'
            }
            className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-teal-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            {isPaused ? (
              <Play className="h-3 w-3" aria-hidden />
            ) : (
              <Pause className="h-3 w-3" aria-hidden />
            )}
          </button>
        </div>

        <p
          key={`${pathname}-quote-${safeIndex}`}
          className="cc-phrase-stage mt-2 min-h-[2.75rem] text-sm leading-5 text-white/95"
        >
          &ldquo;{current.phrase}&rdquo;
        </p>

        <div className="mt-3 flex items-center gap-1.5" role="group" aria-label="Elegir frase de confianza">
          {phraseSet.items.map((item, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={item.word}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Mostrar pilar: ${item.tag}`}
                aria-current={isActive ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isActive
                    ? 'w-6 bg-emerald-300'
                    : 'w-2 bg-white/30 hover:bg-white/55'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
