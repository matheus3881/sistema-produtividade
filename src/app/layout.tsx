import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { MotionProvider } from '@/components/ui/MotionProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Árvore de Habilidades',
  description: 'Produtividade gamificada com Regra 5/25, pilares fixos e XP acumulativo.',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Skills',
  },
};

export const viewport: Viewport = {
  themeColor: '#09090B',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="min-h-dvh bg-[var(--bg-base)] text-[var(--text-primary)] antialiased selection:bg-white/15 selection:text-white">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
