'use client';

import {
  CheckCircle2,
  Clock,
  FileText,
  ListPlus,
  Search,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Card, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiDownload, apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage, formatDate, formatDateTime, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { Pagination as PaginationMeta, SellerApplication } from '@/lib/types';

const TABS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

type DecisionKind = 'approve' | 'reject';

export function AdminApplicationsView() {
  const { success, error: toastError } = useToast();
  const [status, setStatus] = useState('PENDING');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (status) query.set('status', status);
  if (search) query.set('search', search);

  const state = useApiData<{ applications: SellerApplication[]; pagination: PaginationMeta }>(
    `/api/v1/admin/sellers/applications?${query.toString()}`,
  );

  const [decision, setDecision] = useState<{ app: SellerApplication; kind: DecisionKind } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const applications = state.data?.applications ?? [];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const openDecision = (app: SellerApplication, kind: DecisionKind) => {
    setDecision({ app, kind });
    setNote('');
  };

  const submitDecision = async () => {
    if (!decision) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/admin/sellers/applications/${decision.app.id}/${decision.kind}`, {
        method: 'PATCH',
        body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
      });
      success(
        decision.kind === 'approve'
          ? `Application approved — ${decision.app.businessName || 'the seller'} can now list items.`
          : `Application rejected${decision.app.businessName ? ` for ${decision.app.businessName}` : ''}.`,
      );
      setDecision(null);
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <ListPlus className="size-6 text-brand-600" /> Seller Applications
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review seller applications and approve or reject them with optional notes.
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
                status === tab.value
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-brand-50 text-brand-800 hover:bg-brand-100',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <form onSubmit={submitSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by applicant, email, business or statement…"
              className="pl-9"
              aria-label="Search seller applications"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading applications…" />
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<ListPlus className="size-6" />}
          title={status === 'PENDING' ? 'No pending applications' : 'No applications found'}
          description={
            status === 'PENDING'
              ? 'You are all caught up. New seller applications will appear here for review.'
              : 'Try another status tab or clear the search to see more applications.'
          }
          action={
            status !== '' ? (
              <Button variant="outline" size="sm" onClick={() => setStatus('')}>
                View all applications
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {applications.map((app) => {
              const document = app.nidOrDocument?.trim();
              const isUrl = document ? /^https?:\/\/\S+$/i.test(document) : false;
              return (
                <Card key={app.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-100 bg-brand-50/40 px-5 py-3.5">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-brand-950">
                        {app.businessName || 'Unnamed business'}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Submitted {formatDate(app.createdAt)} · Last updated {formatDate(app.updatedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={app.status} />
                      <span
                        className="font-mono text-[10px] text-slate-400"
                        title="Applicant user ID"
                      >
                        {app.userId}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-4 p-5 lg:grid-cols-[1.2fr_0.8fr]">
                    <div className="space-y-3 text-sm">
                      {app.businessDescription ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Business description
                          </p>
                          <p className="mt-1 leading-6 text-slate-700">{app.businessDescription}</p>
                        </div>
                      ) : null}
                      {app.statement ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Statement
                          </p>
                          <p className="mt-1 whitespace-pre-line leading-6 text-slate-700">{app.statement}</p>
                        </div>
                      ) : null}
                      {!app.businessName && !app.businessDescription && !app.statement ? (
                        <p className="text-sm text-slate-500">
                          The applicant did not include additional business details.
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-3">
                      <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3 text-sm">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          <FileText className="size-3.5" /> Document
                        </p>
                        {document ? (
                          /^doc:[a-f0-9]{24}$/i.test(document) ? (
                            <Button variant="outline" size="sm" className="mt-2" onClick={async () => {
                              try { await apiDownload(`/api/v1/admin/sellers/applications/${app.id}/document`, 'seller-document'); }
                              catch (err) { toastError(errorMessage(err)); }
                            }}>Download private document</Button>
                          ) : isUrl ? (
                            <a
                              href={document}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="mt-1 block break-all text-xs font-semibold text-brand-700 underline"
                            >
                              {document}
                            </a>
                          ) : (
                            <p className="mt-1 break-all font-mono text-xs font-semibold text-brand-900">
                              {document}
                            </p>
                          )
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">No document provided</p>
                        )}
                      </div>

                      {app.decisionNote || app.decidedAt ? (
                        <div className="rounded-xl border border-brand-100 p-3 text-xs text-slate-600">
                          {app.decidedAt ? (
                            <p className="flex items-center gap-1.5">
                              <Clock className="size-3.5 text-brand-600" /> Decided{' '}
                              {formatDateTime(app.decidedAt)}
                            </p>
                          ) : null}
                          {app.decisionNote ? (
                            <p className="mt-1.5 leading-5">
                              <span className="font-semibold text-brand-900">Note:</span>{' '}
                              {app.decisionNote}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {app.status === 'PENDING' ? (
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => openDecision(app, 'approve')}>
                            <CheckCircle2 className="size-3.5" /> Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => openDecision(app, 'reject')}
                          >
                            <XCircle className="size-3.5" /> Reject
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
          <Pagination
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(decision)}
        onClose={() => {
          if (!busy) setDecision(null);
        }}
        title={
          decision?.kind === 'approve'
            ? 'Approve seller application?'
            : 'Reject seller application?'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDecision(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={decision?.kind === 'approve' ? 'primary' : 'danger'}
              loading={busy}
              onClick={() => void submitDecision()}
            >
              {decision?.kind === 'approve' ? (
                <>
                  <CheckCircle2 className="size-4" /> Approve application
                </>
              ) : (
                <>
                  <XCircle className="size-4" /> Reject application
                </>
              )}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          {decision?.kind === 'approve'
            ? 'Approving upgrades the applicant to an approved seller. They will be notified immediately and can start listing items.'
            : 'Rejecting keeps the applicant as a buyer. They will be notified with your note (if provided) and can reapply with updated details.'}
        </p>
        {decision ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {decision.app.businessName || 'Unnamed business'}
          </p>
        ) : null}
        <label htmlFor="decision-note" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
          Note {decision?.kind === 'approve' ? '(optional)' : '(recommended)'}
        </label>
        <Textarea
          id="decision-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={
            decision?.kind === 'approve'
              ? 'Welcome message or next steps for the seller…'
              : 'Explain what needs to change before they reapply…'
          }
          rows={3}
          maxLength={500}
        />
      </Modal>
    </div>
  );
}
