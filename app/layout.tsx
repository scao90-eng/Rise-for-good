import type { Metadata } from 'next';
import { Cormorant_Garamond, Inter } from 'next/font/google';
import './globals.css';

const display = Cormorant_Garamond({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--f-display' });
const ui = Inter({ subsets: ['latin'], variable: '--f-ui' });

// Gestionale con dati sempre aggiornati: nessuna pagina va messa in cache.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Rise for Good · Gestionale', template: '%s · Rise for Good' },
  description: 'Gestionale RISE FOR GOOD S.L.: LUCE, Bootcamp Forza per il bene, rate, fatture e documenti.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={`${display.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
