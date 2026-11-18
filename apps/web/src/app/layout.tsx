import type { Metadata, Viewport } from 'next';
import { COIN_NOTICE } from '@gamezone/shared';
import { AuthProvider } from '@/lib/auth-context';
import { AuthSheetProvider } from '@/components/auth-sheet';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { BottomNav } from '@/components/bottom-nav';
import './globals.css';

export const metadata: Metadata = {
  title: 'GameZone — free-to-play coin games',
  description: COIN_NOTICE,
  manifest: '/manifest.webmanifest',
  applicationName: 'GameZone',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b0e14',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

/** Applies the saved theme before first paint so the page never flashes the wrong one. */
const themeScript = `try{var t=localStorage.getItem('gz-theme');if(t==='light')document.documentElement.classList.add('light')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <AuthProvider>
          <AuthSheetProvider>
            <div className="mx-auto flex min-h-dvh w-full max-w-screen-sm flex-col">
              <SiteHeader />
              <main className="flex-1 pb-20">{children}</main>
              <SiteFooter />
            </div>
            <BottomNav />
          </AuthSheetProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
