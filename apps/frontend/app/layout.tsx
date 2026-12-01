import type { Metadata } from 'next';
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { ToastProvider, ToastRegion } from '@/components/ui/ToastRegion';
import { AuthProvider } from '@/lib/auth';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: '--font-ibm-plex-mono',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'CareConnect | Plataforma de Cuidado y Asistencia',
    template: '%s | CareConnect',
  },
  description:
    'Conectamos familias con cuidadores certificados y verificados para el cuidado de adultos mayores, niños y personas con discapacidad.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable} min-h-dvh bg-[#f8fafc] antialiased`}
    >
      <body className="flex min-h-dvh flex-col bg-[#f8fafc] font-sans text-slate-900">
        <AuthProvider>
          <ToastProvider>
            {children}
            <ToastRegion />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
