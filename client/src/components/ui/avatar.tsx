import { initialsOf } from '@/lib/format';
import { cn } from '@/lib/cn';

export function Avatar({
  name,
  email,
  src,
  size = 'md',
  className,
}: {
  name?: string | null;
  email?: string | null;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes = {
    sm: 'size-8 text-xs',
    md: 'size-10 text-sm',
    lg: 'size-14 text-lg',
    xl: 'size-20 text-2xl',
  } as const;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name ?? 'User avatar'}
        className={cn('shrink-0 rounded-full border border-brand-200 object-cover', sizes[size], className)}
      />
    );
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-emerald-700 font-bold text-white',
        sizes[size],
        className,
      )}
    >
      {initialsOf(name, email)}
    </span>
  );
}
