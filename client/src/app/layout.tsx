import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Suspense } from 'react';

import { AssistantFab } from '@/components/layout/site-header';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { Providers } from '@/components/providers/providers';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Bechedaw — Buy & Sell Pre-Owned in Bangladesh',
    template: '%s · Bechedaw',
  },
  description:
    'Bechedaw is a community marketplace to buy and sell pre-owned products across Bangladesh with verified sellers, moderated listings and secure payments.',
};

function HeaderFallback() {
  return (
    <header className="sticky top-0 z-50 border-b border-brand-100 bg-white/90">
      <div className="h-7 bg-gradient-to-r from-brand-800 via-brand-700 to-emerald-600" />
      <div className="page-wrap flex h-16 items-center gap-2">
        <span className="text-xl font-extrabold tracking-tight text-brand-900">
          Beche<span className="text-brand-500">daw</span>
        </span>
      </div>
    </header>
  );
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>
          <Suspense fallback={<HeaderFallback />}>
            <SiteHeader />
          </Suspense>
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <AssistantFab />
        </Providers>
      </body>
    </html>
  );
}
