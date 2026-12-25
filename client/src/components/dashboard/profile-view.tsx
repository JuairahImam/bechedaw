'use client';

import { Building2, Check, Mail, Phone, Save, ShieldCheck, User } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClasses } from '@/components/ui/button';
import { Badge, Card, StatusBadge } from '@/components/ui/card';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/form';
import { apiFetch } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { Profile } from '@/lib/types';

function ProfileContent() {
  const { profile, reloadProfile } = useAuth();
  const { success } = useToast();

  const [name, setName] = useState(profile?.name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [profileImage, setProfileImage] = useState(profile?.profileImage ?? '');
  const [businessName, setBusinessName] = useState(profile?.businessName ?? '');
  const [businessDescription, setBusinessDescription] = useState(profile?.businessDescription ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!profile) return null;

  const showBusinessFields = profile.role === 'SELLER' || profile.sellerStatus === 'PENDING';

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);

    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (phone.trim() && !/^\+?[0-9][0-9\s-]{5,19}$/.test(phone.trim())) {
      setError('Phone number looks invalid. Use digits, spaces, + or - (e.g. +8801712345678).');
      return;
    }
    if (profileImage.trim() && !/^https?:\/\/\S+$/i.test(profileImage.trim())) {
      setError('Profile image must be an http(s) URL.');
      return;
    }
    if (showBusinessFields && businessName.trim() && businessName.trim().length < 2) {
      setError('Business name must be at least 2 characters.');
      return;
    }
    if (showBusinessFields && businessDescription.trim() && businessDescription.trim().length < 2) {
      setError('Business description must be at least 2 characters.');
      return;
    }

    const payload: Record<string, string | null> = {
      name: name.trim(),
      phone: phone.trim() ? phone.trim() : null,
      address: address.trim() ? address.trim() : null,
      profileImage: profileImage.trim() ? profileImage.trim() : null,
    };
    if (showBusinessFields) {
      payload.businessName = businessName.trim() ? businessName.trim() : null;
      payload.businessDescription = businessDescription.trim() ? businessDescription.trim() : null;
    }

    setSaving(true);
    try {
      await apiFetch<{ success: true; data: { profile: Profile } }>('/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await reloadProfile();
      setSaved(true);
      success('Profile updated.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <User className="size-6 text-brand-600" /> Profile Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Keep your contact details up to date so sellers and deliveries can reach you.
        </p>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={name || profile.name} email={profile.email} src={profileImage.trim() || null} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-extrabold text-brand-950">
                {name || profile.name || 'Bechedaw member'}
              </h2>
              <Badge tone={profile.role === 'ADMIN' ? 'violet' : profile.role === 'SELLER' ? 'green' : 'sky'}>
                {profile.role}
              </Badge>
              {profile.sellerStatus !== 'NOT_APPLIED' ? (
                <StatusBadge status={profile.sellerStatus} />
              ) : null}
            </div>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
              <Mail className="size-3.5" /> {profile.email}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Email is managed by your login and cannot be changed here.
            </p>
          </div>
          {profile.role !== 'ADMIN' && profile.sellerStatus === 'NOT_APPLIED' ? (
            <Link href="/dashboard/seller/apply" className={buttonClasses('outline', 'sm')}>
              Become a seller
            </Link>
          ) : null}
        </div>
      </Card>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {saved ? (
        <Alert tone="success">
          <span className="inline-flex items-center gap-1.5">
            <Check className="size-4" /> Your profile changes have been saved.
          </span>
        </Alert>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
            <Phone className="size-4.5 text-brand-600" /> Contact information
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="profile-name" required>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your full name"
                maxLength={100}
                required
              />
            </Field>
            <Field label="Phone number" htmlFor="profile-phone" hint="Used for delivery coordination.">
              <Input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+8801712345678"
              />
            </Field>
            <Field label="Profile image URL" htmlFor="profile-image" className="sm:col-span-2" hint="Optional http(s) link to a profile photo.">
              <Input
                id="profile-image"
                type="url"
                value={profileImage}
                onChange={(event) => setProfileImage(event.target.value)}
                placeholder="https://example.com/avatar.jpg"
              />
            </Field>
            <Field label="Default delivery address" htmlFor="profile-address" className="sm:col-span-2">
              <Textarea
                id="profile-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="House, road, area, city — prefilled at checkout"
                rows={2}
                maxLength={300}
              />
            </Field>
          </div>
        </Card>

        {showBusinessFields ? (
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-950">
              <Building2 className="size-4.5 text-brand-600" /> Business details
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Shown to buyers on your listings and seller profile.
            </p>
            <div className="mt-4 space-y-4">
              <Field label="Business / shop name" htmlFor="profile-business-name">
                <Input
                  id="profile-business-name"
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  placeholder="e.g. Dhaka Preloved Finds"
                  maxLength={100}
                />
              </Field>
              <Field label="Business description" htmlFor="profile-business-desc">
                <Textarea
                  id="profile-business-desc"
                  value={businessDescription}
                  onChange={(event) => setBusinessDescription(event.target.value)}
                  placeholder="Tell buyers what you sell and how you work."
                  rows={3}
                  maxLength={1000}
                />
              </Field>
            </div>
          </Card>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={saving}>
            <Save className="size-4" /> Save changes
          </Button>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="size-3.5 text-brand-600" /> Your data is only used to operate Bechedaw.
          </span>
        </div>
      </form>
    </div>
  );
}

export function ProfileView() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
