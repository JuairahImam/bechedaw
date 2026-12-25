'use client';

import {
  Bell,
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sprout,
  Store,
  User,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { useAuth } from '@/components/providers/auth-provider';
import { useCart } from '@/components/providers/cart-provider';
import { Avatar } from '@/components/ui/avatar';
import { buttonClasses } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';

const navLinks = [
  { href: '/', label: 'Home' },
  { href: '/listings', label: 'Browse' },
  { href: '/categories', label: 'Categories' },
  { href: '/assistant', label: 'AI Assistant' },
  { href: '/about', label: 'About us' },
  { href: '/contact', label: 'Contact' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { status, profile, signOutUser } = useAuth();
  const { count } = useCart();
  const [query, setQuery] = useState('');
  const [nav, setNav] = useState<{ path: string; mobileOpen: boolean; accountOpen: boolean }>({
    path: pathname,
    mobileOpen: false,
    accountOpen: false,
  });
  const onCurrentPath = nav.path === pathname;
  const mobileOpen = onCurrentPath && nav.mobileOpen;
  const menuOpen = onCurrentPath && nav.accountOpen;
  const unreadKey = status === 'authenticated' ? (profile?.id ?? null) : null;
  const [unreadState, setUnreadState] = useState<{ key: string; count: number } | null>(null);
  const unread = unreadKey && unreadState?.key === unreadKey ? unreadState.count : 0;
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleMobileMenu = () => {
    setNav((prev) => {
      const active = prev.path === pathname;
      return {
        path: pathname,
        mobileOpen: !(active && prev.mobileOpen),
        accountOpen: active ? prev.accountOpen : false,
      };
    });
  };

  const toggleAccountMenu = () => {
    setNav((prev) => {
      const active = prev.path === pathname;
      return {
        path: pathname,
        mobileOpen: active ? prev.mobileOpen : false,
        accountOpen: !(active && prev.accountOpen),
      };
    });
  };

  const closeMenus = () => {
    setNav({ path: pathname, mobileOpen: false, accountOpen: false });
  };

  useEffect(() => {
    if (!unreadKey) return;
    let cancelled = false;
    const load = () => {
      apiFetch<{ success: true; data: { unreadCount: number } }>(
        '/api/v1/notifications?limit=1&unreadOnly=true',
      )
        .then((res) => {
          if (!cancelled) setUnreadState({ key: unreadKey, count: res.data.unreadCount ?? 0 });
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [unreadKey, pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setNav((prev) => ({ ...prev, path: pathname, accountOpen: false }));
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen, pathname]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/listings?search=${encodeURIComponent(trimmed)}` : '/listings');
  };

  const isSeller = profile?.role === 'SELLER' && profile.sellerStatus === 'APPROVED';
  const isAdmin = profile?.role === 'ADMIN';

  const sellHref = !profile
    ? '/sign-up?role=seller'
    : isSeller
      ? '/dashboard/seller/listings/new'
      : '/dashboard/seller/apply';

  return (
    <header className="sticky top-0 z-50 border-b border-brand-100 bg-white/90 backdrop-blur-md">
      <div className="bg-gradient-to-r from-brand-800 via-brand-700 to-emerald-600 text-center text-[11px] font-medium tracking-wide text-brand-50">
        <div className="page-wrap py-1.5">
          Verified sellers · Admin-moderated listings · Secure payments
        </div>
      </div>

      <div className="page-wrap flex h-16 items-center gap-3">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Bechedaw home">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
            <Sprout className="size-5" />
          </span>
          <span className="text-xl font-extrabold tracking-tight text-brand-900">
            Beche<span className="text-brand-500">daw</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-semibold transition',
                  active ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800',
                )}
              >
                {link.label}
              </Link>
            );
          })}
          <Link
            href={sellHref}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-800"
          >
            Sell
          </Link>
        </nav>

        <form onSubmit={onSearch} className="relative mx-auto hidden w-full max-w-md md:block">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pre-owned treasures…"
            aria-label="Search listings"
            className="input-base h-10 rounded-full pl-10 pr-4"
          />
        </form>

        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/wishlist"
            className="relative hidden size-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-brand-50 hover:text-brand-800 sm:inline-flex"
            aria-label="Wishlist"
          >
            <Heart className="size-5" />
          </Link>
          <Link
            href="/cart"
            className="relative inline-flex size-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-brand-50 hover:text-brand-800"
            aria-label={`Cart with ${count} items`}
          >
            <ShoppingCart className="size-5" />
            {count > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                {count > 99 ? '99+' : count}
              </span>
            ) : null}
          </Link>

          {status === 'authenticated' ? (
            <>
              <Link
                href="/dashboard/notifications"
                className="relative hidden size-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-brand-50 hover:text-brand-800 sm:inline-flex"
                aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
              >
                <Bell className="size-5" />
                {unread > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-5 text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                ) : null}
              </Link>

              <div className="relative hidden sm:block" ref={menuRef}>
                <button
                  type="button"
                  onClick={toggleAccountMenu}
                  className="flex items-center gap-1.5 rounded-full border border-brand-100 py-1 pl-1 pr-2.5 transition hover:border-brand-300 hover:bg-brand-50"
                  aria-expanded={menuOpen}
                >
                  <Avatar
                    name={profile?.name}
                    email={profile?.email}
                    src={profile?.profileImage}
                    size="sm"
                  />
                  <span className="max-w-24 truncate text-sm font-semibold text-brand-950">
                    {profile?.name || profile?.email?.split('@')[0]}
                  </span>
                  <ChevronDown className="size-3.5 text-slate-400" />
                </button>

                {menuOpen ? (
                  <div className="surface absolute right-0 top-12 w-60 overflow-hidden p-1.5 shadow-lift">
                    <div className="border-b border-brand-50 px-3 py-2">
                      <p className="truncate text-sm font-bold text-brand-950">
                        {profile?.name || 'Bechedaw member'}
                      </p>
                      <p className="truncate text-xs text-slate-500">{profile?.email}</p>
                    </div>
                    <MenuLink
                      href="/dashboard"
                      icon={<LayoutDashboard className="size-4" />}
                      label="Dashboard"
                      onSelect={closeMenus}
                    />
                    <MenuLink
                      href="/dashboard/profile"
                      icon={<User className="size-4" />}
                      label="Profile"
                      onSelect={closeMenus}
                    />
                    <MenuLink
                      href="/dashboard/user/orders"
                      icon={<Package className="size-4" />}
                      label="My orders"
                      onSelect={closeMenus}
                    />
                    {isSeller ? (
                      <MenuLink
                        href="/dashboard/seller"
                        icon={<Store className="size-4" />}
                        label="Seller hub"
                        onSelect={closeMenus}
                      />
                    ) : (
                      <MenuLink
                        href="/dashboard/seller/apply"
                        icon={<Store className="size-4" />}
                        label="Become a seller"
                        onSelect={closeMenus}
                      />
                    )}
                    {isAdmin ? (
                      <MenuLink
                        href="/dashboard/admin"
                        icon={<ShieldCheck className="size-4" />}
                        label="Admin panel"
                        onSelect={closeMenus}
                      />
                    ) : null}
                    <MenuLink
                      href="/dashboard/notifications"
                      icon={<Bell className="size-4" />}
                      label={`Notifications${unread > 0 ? ` (${unread})` : ''}`}
                      onSelect={closeMenus}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        closeMenus();
                        await signOutUser();
                        router.push('/');
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                    >
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          ) : status === 'loading' ? (
            <div className="hidden h-9 w-24 animate-pulse rounded-full bg-brand-50 sm:block" />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/sign-in" className={buttonClasses('ghost', 'sm')}>
                Sign in
              </Link>
              <Link href="/sign-up" className={buttonClasses('primary', 'sm')}>
                Join free
              </Link>
            </div>
          )}

          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-brand-50 lg:hidden"
            onClick={toggleMobileMenu}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="border-t border-brand-100 bg-white lg:hidden">
          <div className="page-wrap space-y-3 py-4">
            <form onSubmit={onSearch} className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search listings…"
                className="input-base pl-10"
              />
            </form>
            <nav className="grid gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={closeMenus}
                  className="rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href={sellHref}
                onClick={closeMenus}
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50"
              >
                Sell an item
              </Link>
              <Link
                href="/wishlist"
                onClick={closeMenus}
                className="rounded-lg px-3 py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50"
              >
                Wishlist
              </Link>
            </nav>
            {status === 'authenticated' ? (
              <div className="grid grid-cols-2 gap-2 border-t border-brand-100 pt-3">
                <Link href="/dashboard" onClick={closeMenus} className={buttonClasses('secondary', 'md')}>
                  <LayoutDashboard className="size-4" /> Dashboard
                </Link>
                <Link
                  href="/dashboard/notifications"
                  onClick={closeMenus}
                  className={buttonClasses('outline', 'md')}
                >
                  <Bell className="size-4" /> Notifications{unread > 0 ? ` (${unread})` : ''}
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    closeMenus();
                    await signOutUser();
                    router.push('/');
                  }}
                  className={buttonClasses('danger', 'md', 'col-span-2')}
                >
                  <LogOut className="size-4" /> Sign out
                </button>
              </div>
            ) : status === 'unauthenticated' ? (
              <div className="grid grid-cols-2 gap-2 border-t border-brand-100 pt-3">
                <Link href="/sign-in" className={buttonClasses('outline', 'md')}>
                  Sign in
                </Link>
                <Link href="/sign-up" className={buttonClasses('primary', 'md')}>
                  Join free
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}

function MenuLink({
  href,
  icon,
  label,
  onSelect,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  onSelect?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onSelect}
      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-brand-900 transition hover:bg-brand-50"
    >
      {icon}
      {label}
    </Link>
  );
}

export function AssistantFab() {
  return (
    <Link
      href="/assistant"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-brand-600 px-4 py-3 text-sm font-bold text-white shadow-lift transition hover:bg-brand-700"
      aria-label="Open Bechedaw AI assistant"
    >
      <Sparkles className="size-4" />
      <span className="hidden sm:inline">Ask AI</span>
    </Link>
  );
}
