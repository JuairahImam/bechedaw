'use client';

import {
  ArrowRight,
  BadgeCheck,
  Clock,
  FileUp,
  ShieldAlert,
  Store,
  Upload,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/form';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatDate } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { SellerApplication } from '@/lib/types';
import { isUploadNotConfigured, uploadFile } from '@/lib/upload';

type SellerFormEdits = {
  businessName?: string;
  businessDescription?: string;
  statement?: string;
  nidOrDocument?: string;
};

function SellerApplyContent() {
  const { profile, reloadProfile } = useAuth();
  const { success, error: toastError } = useToast();
  const appState = useApiData<{ application: SellerApplication | null }>(
    '/api/v1/seller/application/me',
  );

  const [formEdits, setFormEdits] = useState<SellerFormEdits>({});
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);

  const application = appState.data?.application ?? null;
  const sellerStatus = profile?.sellerStatus ?? 'NOT_APPLIED';
  const businessName = formEdits.businessName ?? application?.businessName ?? '';
  const businessDescription =
    formEdits.businessDescription ?? application?.businessDescription ?? '';
  const statement = formEdits.statement ?? application?.statement ?? '';
  const nidOrDocument = formEdits.nidOrDocument ?? application?.nidOrDocument ?? '';
  const updateForm = (field: keyof SellerFormEdits, value: string) => {
    setFormEdits((prev) => ({ ...prev, [field]: value }));
  };

  if (!profile) return null;

  if (sellerStatus === 'APPROVED') {
    return (
      <div className="surface mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <BadgeCheck className="size-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-brand-950">You&apos;re an approved seller!</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Your seller account is active. Head to your seller hub to publish listings, track orders
          and view analytics.
        </p>
        <Link href="/dashboard/seller" className={buttonClasses('primary', 'md', 'mt-5')}>
          <Store className="size-4" /> Open seller hub <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  const pending = sellerStatus === 'PENDING';
  const suspended = sellerStatus === 'SUSPENDED';
  const rejected = sellerStatus === 'REJECTED';

  const onDocumentFile = async (file: File | null) => {
    if (!file) return;
    setUploadNote(null);
    setUploading(true);
    try {
      const upload = await uploadFile(file, 'document');
      updateForm('nidOrDocument', upload.url);
      setUploadNote(`Uploaded ${upload.originalName} (${upload.provider}).`);
      success('Document uploaded.');
    } catch (err) {
      if (isUploadNotConfigured(err)) {
        setUploadNote(
          'Private document upload is temporarily unavailable. Contact support before sharing identity documents.',
        );
      } else {
        toastError(errorMessage(err));
      }
    } finally {
      setUploading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (businessName.trim().length < 2 || businessDescription.trim().length < 2 || !nidOrDocument.trim()) {
      setError('Enter your business name, description and a document link or reference.');
      return;
    }
    if (statement.trim().length > 1000) {
      setError('Statement must be 1000 characters or fewer.');
      return;
    }
    if (nidOrDocument.trim()) {
      const value = nidOrDocument.trim();
      const isUrl = /^https?:\/\/\S+$/i.test(value);
      const isRef = /^[A-Za-z0-9._:/-]{3,128}$/.test(value);
      if (!isUrl && !isRef) {
        setError('Document must be an http(s) URL or a 3–128 character reference ID.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const body: Record<string, string> = {};
      if (businessName.trim()) body.businessName = businessName.trim();
      if (businessDescription.trim()) body.businessDescription = businessDescription.trim();
      if (statement.trim()) body.statement = statement.trim();
      if (nidOrDocument.trim()) body.nidOrDocument = nidOrDocument.trim();

      await apiFetch(pending ? '/api/v1/seller/application/me' : '/api/v1/seller/apply', {
        method: pending ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
      success('Seller application submitted for review.');
      setFormEdits({});
      await reloadProfile();
      appState.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Seller onboarding</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <Store className="size-6 text-brand-600" /> Become a Bechedaw seller
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Tell us a little about what you sell. Our admin team reviews every application to keep
          the marketplace trustworthy.
        </p>
      </div>

      {(pending || application) && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-brand-950">Your application</h2>
            <StatusBadge status={application?.status ?? sellerStatus} />
          </div>
          {appState.loading ? (
            <p className="mt-2 text-sm text-slate-500">Loading application…</p>
          ) : application ? (
            <div className="mt-3 space-y-1.5 text-sm text-slate-600">
              <p>
                Submitted {formatDate(application.createdAt)} · Last updated{' '}
                {formatDate(application.updatedAt)}
              </p>
              {application.businessName ? (
                <p>
                  <span className="font-semibold text-brand-900">Business:</span>{' '}
                  {application.businessName}
                </p>
              ) : null}
              {application.statement ? (
                <p className="leading-6">
                  <span className="font-semibold text-brand-900">Statement:</span>{' '}
                  {application.statement}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      )}

      {pending ? (
        <Alert tone="info" title="Application under review">
          <span className="inline-flex items-start gap-2">
            <Clock className="mt-1 size-4 shrink-0" />
            Your seller application is pending admin approval. You&apos;ll receive a notification
            once a decision is made. Selling features unlock automatically after approval.
          </span>
        </Alert>
      ) : null}

      {suspended ? (
        <Alert tone="error" title="Seller account suspended">
          <span className="inline-flex items-start gap-2">
            <ShieldAlert className="mt-1 size-4 shrink-0" />
            Your seller account is suspended. Please contact Bechedaw support to resolve this.
          </span>
        </Alert>
      ) : null}

      {rejected ? (
        <Alert tone="warning" title="Previous application not approved">
          <span className="inline-flex items-start gap-2">
            <XCircle className="mt-1 size-4 shrink-0" />
            You can update your details and submit a new application below.
          </span>
        </Alert>
      ) : null}

      {!suspended && !appState.loading ? (
        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-bold text-brand-950">Seller application form</h2>
          <p className="mt-1 text-sm text-slate-500">
Provide your business details and a document for admin review.
          </p>
          {error ? (
            <Alert tone="error" className="mt-4">
              {error}
            </Alert>
          ) : null}
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business / shop name" required htmlFor="apply-business-name" hint="2–100 characters">
                <Input
                  id="apply-business-name"
                  value={businessName}
                  onChange={(event) => updateForm('businessName', event.target.value)}
                  placeholder="e.g. Nafisa's Preloved Corner"
                  maxLength={100}
                />
              </Field>
              <Field
                label="Document link or reference"
                required
                htmlFor="apply-document"
                hint="Upload a private document or enter a reference ID"
              >
                <div className="flex gap-2">
                  <Input
                    id="apply-document"
                    value={nidOrDocument}
                    onChange={(event) => updateForm('nidOrDocument', event.target.value)}
                    placeholder="https://… or DOC-REF-123"
                  />
                  <label
                    className={buttonClasses(
                      'outline',
                      'md',
                      `cursor-pointer shrink-0${uploading ? ' pointer-events-none opacity-60' : ''}`,
                    )}
                  >
                    <Upload className="size-4" />
                    {uploading ? 'Uploading…' : 'Upload'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        event.target.value = '';
                        void onDocumentFile(file);
                      }}
                    />
                  </label>
                </div>
              </Field>
            </div>
            {uploadNote ? (
              <p className="flex items-start gap-1.5 text-xs leading-5 text-amber-700">
                <FileUp className="mt-0.5 size-3.5 shrink-0" /> {uploadNote}
              </p>
            ) : null}

            <Field label="Business description" required htmlFor="apply-business-desc" hint="2–1000 characters">
              <Textarea
                id="apply-business-desc"
                value={businessDescription}
                onChange={(event) => updateForm('businessDescription', event.target.value)}
                placeholder="What kinds of products do you plan to sell? Where are you located?"
                maxLength={1000}
                rows={3}
              />
            </Field>

            <Field label="Why do you want to sell on Bechedaw?" htmlFor="apply-statement" hint="Optional, up to 1000 characters">
              <Textarea
                id="apply-statement"
                value={statement}
                onChange={(event) => updateForm('statement', event.target.value)}
                placeholder="Share your experience and what buyers can expect from you."
                maxLength={1000}
                rows={4}
              />
            </Field>

            <Button type="submit" loading={submitting} size="lg">
              {pending ? 'Update pending application' : 'Submit application'}
            </Button>
          </form>
        </Card>
      ) : null}

      {appState.error && !application ? (
        <ErrorState message={appState.error} onRetry={appState.reload} />
      ) : null}
    </div>
  );
}

export function SellerApplyView() {
  return (
    <AuthGuard>
      <SellerApplyContent />
    </AuthGuard>
  );
}
