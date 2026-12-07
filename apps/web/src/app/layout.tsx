import type { Metadata, Viewport } from 'next';
import { SEARCH_TERMS, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/seo';
import { AuthProvider } from '@/lib/auth-context';
import { AuthSheetProvider } from '@/components/auth-sheet';
import { FundsSheetProvider } from '@/components/funds-sheet';
import { ToastProvider } from '@/components/toast';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { BottomNav } from '@/components/bottom-nav';
import './globals.css';

export const metadata: Metadata = {
  // Every relative URL below — canonicals, card images — resolves against this.
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    // Each screen supplies its own name; the brand is appended once, here, so no page
    // has to remember to add it and none of them can spell it differently.
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [...SEARCH_TERMS],
  manifest: '/manifest.webmanifest',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    locale: 'en_IN',
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: SITE_NAME }],
  },
  twitter: {
    card: 'summary',
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: ['/icons/icon-512.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

/**
 * What the site is, in the form a search engine parses rather than reads.
 *
 * Only facts that hold: the name, the address, the age limit. No rating, no review
 * count and no offer — structured data that claims those without them being true is
 * the kind a search engine penalises once it notices, and it would be a lie besides.
 */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: 'en-IN',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
    },
    {
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      description: SITE_DESCRIPTION,
      // The one audience restriction that is not negotiable.
      audience: { '@type': 'PeopleAudience', suggestedMinAge: 18 },
    },
  ],
};

export const viewport: Viewport = {
  themeColor: '#9333ea',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

/** Applies the saved theme before first paint so the page never flashes the wrong one. */
const themeScript = `try{var t=localStorage.getItem('gz-theme');if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          type="application/ld+json"
          // Serialised from the object above rather than written out as a string, so the
          // markup and the facts can never fall out of step.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
      </head>
      <body className="min-h-dvh">
        <AuthProvider>
          <ToastProvider>
            <AuthSheetProvider>
              <FundsSheetProvider>
                <div className="mx-auto flex min-h-dvh w-full max-w-screen-sm flex-col">
                  <SiteHeader />
                  <main className="flex-1">{children}</main>
                  <SiteFooter />
                </div>
                <BottomNav />
              </FundsSheetProvider>
            </AuthSheetProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
