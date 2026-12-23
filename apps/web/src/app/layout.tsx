import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { cookies, headers } from 'next/headers';
import type { ReactNode } from 'react';
import {
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_COOKIE_NAME,
  THEME_INIT_SCRIPT,
  isThemePreference,
} from '@/shared/lib/theme';
import { ToastProvider } from '@/shared/ui/Toast';
import { PwaRegister } from '@/shared/ui/PwaRegister';
import '@/styles/globals.css';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'solodev',
    template: '%s · solodev',
  },
  description:
    'Sistema personal de productividad: horario al minuto, Kanban, hábitos, ejercicio, nutrición, mente y finanzas.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'solodev',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [headerStore, cookieStore] = await Promise.all([headers(), cookies()]);
  const nonce = headerStore.get('x-nonce') ?? undefined;
  const themeCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  const initialTheme = isThemePreference(themeCookie) ? themeCookie : 'dark';
  const initialThemeColor = initialTheme === 'light' ? THEME_COLOR_LIGHT : THEME_COLOR_DARK;

  return (
    <html
      lang="es-BO"
      data-theme={initialTheme}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <head>
        <meta name="theme-color" content={initialThemeColor} suppressHydrationWarning />
        <script nonce={nonce} suppressHydrationWarning>
          {THEME_INIT_SCRIPT}
        </script>
      </head>
      <body>
        <ToastProvider>
          <PwaRegister />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
