'use client';

import {
  BarChart3,
  Bell,
  ClipboardList,
  CreditCard,
  FolderTree,
  Heart,
  LayoutDashboard,
  ListPlus,
  Package,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tags,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useAuth } from '@/components/providers/auth-provider';
import { Avatar } from '@/components/ui/avatar';
import { Badge, StatusBadge } from '@/components/ui/card';
import { cn } from '@/lib/cn';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
}

function DashboardNav() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const { profile, signOutUser } = useAuth();

  if (!profile) return null;
  const isAdmin = profile.role === 'ADMIN';
  const isApprovedSeller = profile.role === 'SELLER' && profile.sellerStatus === 'APPROVED';

  const overview: NavItem[] = [
    { href: '/dashboard', label: 'Overview', icon: <LayoutDashboard className="size-4" />, exact: true },
  ];

  const buyerItems: NavItem[] = [
    { href: '/dashboard/user/orders', label: 'My Orders', icon: <Package className="size-4" /> },
    { href: '/dashboard/user/payments', label: 'My Payments', icon: <CreditCard className="size-4" /> },
    { href: '/dashboard/user/reviews', label: 'My Reviews', icon: <Star className="size-4" /> },
    { href: '/wishlist', label: 'Wishlist', icon: <Heart className="size-4" /> },
    { href: '/cart', label: 'Cart', icon: <ShoppingBag className="size-4" /> },
  ];

  const sellerItems: NavItem[] = isApprovedSeller
    ? [
        { href: '/dashboard/seller', label: 'Seller Analytics', icon: <BarChart3 className="size-4" />, exact: true },
        { href: '/dashboard/seller/listings', label: 'My Listings', icon: <Tags className="size-4" /> },
        { href: '/dashboard/seller/listings/new', label: 'New Listing', icon: <PlusCircle className="size-4" /> },
        { href: '/dashboard/seller/sales', label: 'Sales Orders', icon: <ClipboardList className="size-4" /> },
        { href: '/dashboard/seller/payments', label: 'Sales Payments', icon: <CreditCard className="size-4" /> },
        { href: '/dashboard/seller/purchases', label: 'My Purchases', icon: <ShoppingBag className="size-4" /> },
      ]
    : [
        { href: '/dashboard/seller/apply', label: 'Seller Application', icon: <Store className="size-4" /> },
      ];

  const adminItems: NavItem[] = [
    { href: '/dashboard/admin', label: 'Admin Overview', icon: <ShieldCheck className="size-4" />, exact: true },
    { href: '/dashboard/admin/users', label: 'Users', icon: <Users className="size-4" /> },
    { href: '/dashboard/admin/sellers', label: 'Sellers', icon: <Store className="size-4" /> },
    { href: '/dashboard/admin/applications', label: 'Applications', icon: <ListPlus className="size-4" /> },
    { href: '/dashboard/admin/listings', label: 'Listings', icon: <Tags className="size-4" /> },
    { href: '/dashboard/admin/orders', label: 'Orders', icon: <ClipboardList className="size-4" /> },
    { href: '/dashboard/admin/transactions', label: 'Transactions', icon: <CreditCard className="size-4" /> },
    { href: '/dashboard/admin/categories', label: 'Categories', icon: <FolderTree className="size-4" /> },
    { href: '/dashboard/admin/reviews', label: 'Reviews', icon: <Star className="size-4" /> },
  ];

  const generalItems: NavItem[] = [
    { href: '/dashboard/notifications', label: 'Notifications', icon: <Bell className="size-4" /> },
    { href: '/dashboard/profile', label: 'Profile Settings', icon: <User className="size-4" /> },
    { href: '/assistant', label: 'AI Assistant', icon: <Sparkles className="size-4" /> },
  ];

  const groups: Array<{ title: string; items: NavItem[] }> = [
    { title: 'Workspace', items: overview },
    ...(isAdmin ? [{ title: 'Administration', items: adminItems }] : []),
    ...(!isAdmin ? [{ title: 'Buying', items: buyerItems }] : []),
    ...(!isAdmin ? [{ title: 'Selling', items: sellerItems }] : []),
    { title: 'Account', items: generalItems },
  ];

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  return (
    <aside className="surface flex h-fit w-full flex-col overflow-hidden lg:sticky lg:top-28 lg:w-64 lg:shrink-0">
      <div className="flex items-center gap-3 border-b border-brand-100 bg-gradient-to-br from-brand-50 to-white p-4">
        <Avatar name={profile.name} email={profile.email} src={profile.profileImage} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-brand-950">{profile.name || 'Bechedaw member'}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            {isAdmin ? (
              <Badge tone="violet">Admin</Badge>
            ) : isApprovedSeller ? (
              <Badge tone="green">Seller</Badge>
            ) : (
              <Badge tone="sky">Buyer</Badge>
            )}
            {!isAdmin && profile.sellerStatus !== 'NOT_APPLIED' && !isApprovedSeller ? (
              <StatusBadge status={profile.sellerStatus} />
            ) : null}
          </div>
        </div>
      </div>

      <button type="button" className="px-4 py-3 text-left text-sm font-semibold text-brand-700 lg:hidden" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Hide dashboard navigation' : 'Show dashboard navigation'}
      </button>
      <nav className={cn('flex-1 space-y-4 p-3', expanded ? 'block' : 'hidden lg:block')}>
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setExpanded(false)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition',
                    isActive(item)
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-brand-50 hover:text-brand-900',
                  )}
                >
                  {item.icon}
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-brand-100 p-3">
        <button
          type="button"
          onClick={async () => {
            await signOutUser();
            router.push('/');
          }}
          className="w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <div className="page-wrap flex flex-col gap-6 py-8 lg:flex-row lg:items-start">
        <DashboardNav />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </AuthGuard>
  );
}
