'use client';

import { Star } from 'lucide-react';

import { cn } from '@/lib/cn';

export function StarRating({
  value,
  onChange,
  size = 'md',
  className,
}: {
  value: number;
  onChange?: (value: number) => void;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = { sm: 'size-3.5', md: 'size-4.5', lg: 'size-6' } as const;
  const interactive = Boolean(onChange);
  return (
    <div className={cn('inline-flex items-center gap-0.5', className)} aria-label={`Rating ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!interactive}
          onClick={() => onChange?.(star)}
          className={cn(
            'rounded p-0.5 transition',
            interactive ? 'hover:scale-110 cursor-pointer' : 'cursor-default',
          )}
          aria-label={interactive ? `Rate ${star} star${star > 1 ? 's' : ''}` : undefined}
        >
          <Star
            className={cn(
              sizes[size],
              star <= Math.round(value)
                ? 'fill-amber-400 text-amber-400'
                : 'fill-transparent text-brand-200',
            )}
          />
        </button>
      ))}
    </div>
  );
}
