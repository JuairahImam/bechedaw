import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('surface', className)} {...rest} />;
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-brand-100 px-5 py-4', className)}>
      <div>
        <h2 className="text-base font-bold text-brand-950">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

type BadgeTone = 'green' | 'lime' | 'amber' | 'rose' | 'slate' | 'sky' | 'violet';

const toneClasses: Record<BadgeTone, string> = {
  green: 'bg-brand-100 text-brand-800 border-brand-200',
  lime: 'bg-lime-100 text-lime-800 border-lime-200',
  amber: 'bg-amber-100 text-amber-800 border-amber-200',
  rose: 'bg-rose-100 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  sky: 'bg-sky-100 text-sky-800 border-sky-200',
  violet: 'bg-violet-100 text-violet-800 border-violet-200',
};

export function Badge({
  tone = 'green',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const statusTones: Record<string, BadgeTone> = {
  PENDING: 'amber',
  CONFIRMED: 'sky',
  PROCESSING: 'sky',
  SHIPPED: 'violet',
  DELIVERED: 'green',
  CANCELLED: 'slate',
  REJECTED: 'rose',
  APPROVED: 'green',
  ARCHIVED: 'slate',
  PAID: 'green',
  FAILED: 'rose',
  REFUNDED: 'violet',
  PUBLISHED: 'green',
  HIDDEN: 'slate',
  NOT_APPLIED: 'slate',
  SUSPENDED: 'rose',
  SUCCESS: 'green',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = statusTones[status] ?? 'slate';
  return (
    <Badge tone={tone} className={className}>
      {status.replaceAll('_', ' ').toLowerCase()}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const tone: BadgeTone = role === 'ADMIN' ? 'violet' : role === 'SELLER' ? 'green' : 'sky';
  return <Badge tone={tone}>{role}</Badge>;
}
