import { Leaf, Mail, MapPin, ShieldCheck, Sprout } from 'lucide-react';
import Link from 'next/link';

import { Newsletter } from '@/components/info/newsletter';

const exploreLinks = [
  { href: '/listings', label: 'Browse listings' },
  { href: '/categories', label: 'Categories' },
  { href: '/listings?featured=true', label: 'Featured picks' },
  { href: '/assistant', label: 'AI shopping assistant' },
  { href: '/about', label: 'About us' },
  { href: '/contact', label: 'Contact' },
  { href: '/terms', label: 'Terms of use' },
];

const accountLinks = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/dashboard/user/orders', label: 'My orders' },
  { href: '/wishlist', label: 'Wishlist' },
  { href: '/dashboard/seller/apply', label: 'Become a seller' },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-brand-100 bg-gradient-to-b from-brand-50/60 to-brand-100/60">
      <div className="page-wrap grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-1">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white">
              <Sprout className="size-5" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-brand-900">
              Beche<span className="text-brand-500">daw</span>
            </span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-6 text-slate-600">
            Bangladesh&apos;s friendly marketplace for pre-owned goods. Give quality items a second
            life with verified sellers and moderated listings.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-brand-800">
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-sm">
              <ShieldCheck className="size-3.5" /> Verified sellers
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 shadow-sm">
              <Leaf className="size-3.5" /> Reuse &amp; save
            </span>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-brand-900">Explore</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            {exploreLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="transition hover:text-brand-700">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-brand-900">Account</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
            {accountLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="transition hover:text-brand-700">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-brand-900">Marketplace</h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand-600" />
              Serving all 8 divisions of Bangladesh
            </li>
            <li className="flex items-start gap-2">
              <Mail className="mt-0.5 size-4 shrink-0 text-brand-600" />
              <a href="mailto:support@bechedaw.com" className="hover:underline">support@bechedaw.com</a>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
              Stripe &amp; SSLCommerz checkout
            </li>
          </ul>
          <div className="mt-4 flex gap-3 text-sm font-semibold text-brand-700">
            <a href="https://twitter.com/intent/tweet?url=https%3A%2F%2Fbechedaw.com" target="_blank" rel="noreferrer" aria-label="Share Bechedaw on X" className="inline-flex items-center gap-1 hover:underline">
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.6 5.5 22H2.3l7.3-8.5L1.8 2h6.5l4.5 6.7L18.9 2Zm-1.1 18h1.7L7.3 3.9H5.5L17.8 20Z" /></svg>
              X
            </a>
            <a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fbechedaw.com" target="_blank" rel="noreferrer" className="hover:underline">Facebook</a>
          </div>
        </div>
      </div>
      <Newsletter />
      <div className="border-t border-brand-100/80">
        <div className="page-wrap flex flex-col items-center justify-between gap-2 py-5 text-xs text-slate-500 sm:flex-row">
          <p>© Bechedaw. Buy and sell pre-owned with confidence.</p>
          <p>Made for local communities across Bangladesh.</p>
        </div>
      </div>
    </footer>
  );
}
