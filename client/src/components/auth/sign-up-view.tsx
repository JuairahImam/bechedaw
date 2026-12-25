'use client';

import { Eye, EyeOff, Lock, Mail, ShoppingBag, Store, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/form';
import { authClient } from '@/lib/auth-client';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';

type AccountRole = 'buyer' | 'seller';

export function SignUpView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, syncSession } = useAuth();
  const { success, error: toastError } = useToast();
  const [role, setRole] = useState<AccountRole>(
    searchParams.get('role') === 'seller' ? 'seller' : 'buyer',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adminEnrollmentCode, setAdminEnrollmentCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'authenticated') router.replace('/dashboard');
  }, [status, router]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6 || !/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
      setError('Password must be at least 6 characters and include uppercase and lowercase letters.');
      return;
    }
    if (profileImage.trim() && !/^https?:\/\/\S+$/i.test(profileImage.trim())) {
      setError('Enter a valid http(s) profile image URL.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        email: email.trim(),
        password,
        name: name.trim(),
        intendedRole: role === 'seller' ? 'SELLER' : 'BUYER',
        ...(adminEnrollmentCode ? { adminEnrollmentCode } : {}),
      };
      const result = await authClient.signUp.email(payload);
      if (result.error) {
        setError(result.error.message || 'Could not create your account. Please try again.');
        return;
      }
      const synced = await syncSession();
      if (!synced) {
        setError('Your account was created. Please sign in to continue.');
        return;
      }
      if (profileImage.trim()) {
        try {
          await apiFetch('/api/v1/me/profile', {
            method: 'PATCH',
            body: JSON.stringify({ profileImage: profileImage.trim() }),
          });
        } catch {
          toastError('Your account was created, but the profile image could not be saved. Update it in Profile Settings.');
        }
      }
      success(role === 'seller' ? 'Seller account created. Your application is pending review.' : 'Welcome to Bechedaw!');
      router.replace(role === 'seller' ? '/dashboard/seller/apply' : '/dashboard');
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-wrap py-12 lg:py-16">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-brand-100 bg-white shadow-lift">
        <div className="bg-gradient-to-r from-brand-50 via-white to-emerald-50 px-7 pb-6 pt-8 sm:px-10">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Join Bechedaw</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-950 sm:text-3xl">
            Create your free account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Already have an account?{' '}
            <Link href="/sign-in" className="link-green font-semibold">
              Sign in instead
            </Link>
          </p>
        </div>

        <div className="px-7 pb-8 sm:px-10">
          <div className="mb-6 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Account type">
            <button
              type="button"
              role="radio"
              aria-checked={role === 'buyer'}
              onClick={() => setRole('buyer')}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-left transition',
                role === 'buyer'
                  ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200'
                  : 'border-brand-100 bg-white hover:border-brand-300',
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <ShoppingBag className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-brand-950">I want to buy</span>
                <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                  Browse, wishlist, buy and review pre-owned items.
                </span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={role === 'seller'}
              onClick={() => setRole('seller')}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-left transition',
                role === 'seller'
                  ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200'
                  : 'border-brand-100 bg-white hover:border-brand-300',
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <Store className="size-5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-brand-950">I want to sell</span>
                <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                  Create a seller account for admin approval.
                </span>
              </span>
            </button>
          </div>

          {role === 'seller' ? (
            <Alert tone="info" className="mb-5">
              Seller accounts start as <strong>pending</strong>. After signing up you&apos;ll complete a
              pending review. Our admin team will review your seller account.
            </Alert>
          ) : null}

          {error ? (
            <Alert tone="error" className="mb-5">
              {error}
            </Alert>
          ) : null}

          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Field label="Full name" htmlFor="signup-name" required>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="signup-name"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Ayesha Rahman"
                  className="pl-10"
                />
              </div>
            </Field>

            <Field label="Email address" htmlFor="signup-email" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="signup-email"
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

            <Field label="Profile image URL (optional)" htmlFor="signup-image" hint="Use an image link, or upload a photo in Profile Settings later.">
              <Input id="signup-image" type="url" value={profileImage} maxLength={2048} onChange={(event) => setProfileImage(event.target.value)} placeholder="https://example.com/photo.jpg" />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Password"
                htmlFor="signup-password"
                hint="6+ characters with uppercase & lowercase."
                required
              >
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Create a password"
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

              <Field label="Confirm password" htmlFor="signup-confirm" required>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="Repeat password"
                    className="pl-10"
                  />
                </div>
              </Field>
            </div>

            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Have an administrator invitation?</summary>
              <Field label="Administrator invitation code" htmlFor="signup-admin-code" className="mt-3">
                <Input id="signup-admin-code" type="password" autoComplete="off"
                  value={adminEnrollmentCode} onChange={(event) => setAdminEnrollmentCode(event.target.value)} />
              </Field>
            </details>

            <Button type="submit" loading={loading} className="w-full" size="lg">
              {role === 'seller' ? 'Create seller account' : 'Create buyer account'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
