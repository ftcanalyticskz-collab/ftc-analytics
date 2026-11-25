import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { siteOrigin } from '@/lib/site';
import { ThemeScript } from '@/components/shell/ThemeScript';
import './globals.css';

const sans = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-sans', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: 'FTC Analytics', template: '%s — FTC Analytics' },
  description:
    'Global FTC team and event intelligence: teams, robots, events, schedules, standings, awards and records.',
  applicationName: 'FTC Analytics',
};

export const viewport: Viewport = {
  themeColor: '#05060a',
  width: 'device-width',
  initialScale: 1,
};

/**
 * Корневой каркас: только документ и тема.
 *
 * Оболочка сайта -- меню, шапка, подвал -- живёт в `[lang]/layout.tsx`, где
 * известен язык. Здесь не читается ни одна кука и не вызывается ни один
 * провайдер: всё, что этот файл делает, одинаково для любого посетителя, и
 * поэтому не мешает странице кэшироваться.
 *
 * `lang` на `<html>` ставится ниже, в языковом слое; здесь его знать неоткуда.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
