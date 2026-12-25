'use client';

import { Eye, EyeOff, Leaf, Lock, Mail, ShieldCheck, Sprout } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { authClient } from '@/lib/auth-client';

function safeNext(value: string | null): string {
  if (!value) return '/dashboard';
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return '/dashboard';
  return value;
}

export function SignInView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const { status, syncSession } = useAuth();
  const { success } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'authenticated') router.replace(next);
  }, [status, next, router]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(result.error.message || 'Invalid email or password.');
        return;
      }
      await syncSession();
      success('Welcome back!');
      router.replace(next);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrap py-12 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-brand-100 bg-white shadow-lift lg:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-emerald-700 p-10 text-white lg:flex">
          <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-emerald-300/20 blur-2xl" />
          <Link href="/" className="relative inline-flex items-center gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
              <Sprout className="size-5" />
            </span>
            <span className="text-2xl font-extrabold tracking-tight">Bechedaw</span>
          </Link>
          <div className="relative">
            <p className="text-sm font-semibold uppercase tracking-widest text-brand-200">Welcome back</p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight">
              Pick up right where you left off.
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-brand-50/90">
              Track orders, manage your wishlist, chat with the AI assistant and grow your seller
              store — all from one green dashboard.
            </p>
          </div>
          <ul className="relative space-y-2.5 text-sm text-brand-50/90">
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-brand-200" /> Secure JWT-backed sessions
            </li>
            <li className="flex items-center gap-2">
              <Leaf className="size-4 text-brand-200" /> Verified sellers, moderated listings
            </li>
          </ul>
        </div>

        <div className="p-7 sm:p-10">
          <div className="mb-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-brand-950">Sign in to Bechedaw</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              New to Bechedaw?{' '}
              <Link href="/sign-up" className="link-green font-semibold">
                Create a free account
              </Link>
            </p>
          </div>

          {error ? (
            <Alert tone="error" className="mb-5">
              {error}
            </Alert>
          ) : null}

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Field label="Email address" htmlFor="signin-email" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="pl-10"
                />
              </div>
            </Field>

            <Field label="Password" htmlFor="signin-password" required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((show) => !show)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-brand-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            <Button type="submit" loading={loading} className="w-full" size="lg">
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            By signing in you agree to use Bechedaw responsibly and respectfully.
          </p>
        </div>
      </div>
    </div>
  );
}
