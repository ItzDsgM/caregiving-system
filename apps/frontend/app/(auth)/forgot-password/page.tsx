import React from 'react';
import type { Metadata } from 'next';
import { AuthFormSkeleton } from '@/components/auth/AuthFormSkeleton';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { PageSkeletonTransition } from '@/components/ui/PageSkeletons';
import { PageTransition } from '@/components/motion';

export const metadata: Metadata = {
  title: 'Recuperar contraseña',
  description:
    'Solicita un enlace seguro para restablecer la contraseña de tu cuenta CareConnect.',
};

export default function ForgotPasswordPage() {
  return (
    <PageTransition>
      <PageSkeletonTransition skeleton={<AuthFormSkeleton />}>
        <ForgotPasswordForm />
      </PageSkeletonTransition>
    </PageTransition>
  );
}
