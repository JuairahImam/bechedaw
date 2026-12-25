'use client';

import {
  Ban,
  Eye,
  Search,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/providers/toast-provider';
import { Button } from '@/components/ui/button';
import { Badge, Card, RoleBadge, StatusBadge } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Input, Select, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import { errorMessage, formatBdt, formatDate, refName, totalPagesOf } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type {
  OrderStatus,
  Pagination as PaginationMeta,
  PaymentStatus,
  Ref,
  SafeUser,
} from '@/lib/types';

interface UserOrdersResponse {
  user: SafeUser;
  orders: Array<{
    id: string;
    orderNumber: string;
    seller: Ref;
    totalAmount: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
}

const ROLES = ['USER', 'SELLER', 'ADMIN'] as const;
const SELLER_STATUSES = ['NOT_APPLIED', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const;

function UserDetailModal({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const state = useApiData<UserOrdersResponse>(userId ? `/api/v1/admin/users/${userId}` : null);
  return (
    <Modal open={Boolean(userId)} onClose={onClose} title="User details" maxWidth="max-w-2xl">
      {state.loading ? (
        <LoadingBlock label="Loading user…" className="py-10" />
      ) : state.error || !state.data ? (
        <ErrorState message={state.error ?? 'Could not load user'} onRetry={state.reload} />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-xl border border-brand-100 bg-brand-50/50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Name</p>
              <p className="mt-0.5 font-semibold text-brand-950">{state.data.user.name || '—'}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Email</p>
              <p className="mt-0.5 break-all font-semibold text-brand-950">{state.data.user.email}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Role</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <RoleBadge role={state.data.user.role} />
                {state.data.user.sellerStatus !== 'NOT_APPLIED' ? (
                  <StatusBadge status={state.data.user.sellerStatus} />
                ) : null}
                {state.data.user.isBanned ? <Badge tone="rose">Banned</Badge> : null}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">User ID</p>
              <p className="mt-0.5 break-all font-mono text-[11px] text-slate-600">{state.data.user.id}</p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-brand-950">
              Buyer orders ({state.data.orders.length})
            </h3>
            {state.data.orders.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">This user has not placed any orders yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-brand-50 rounded-xl border border-brand-100">
                {state.data.orders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-brand-900">{order.orderNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatDate(order.createdAt)} · Seller: {refName(order.seller)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={order.status} />
                      <StatusBadge status={order.paymentStatus} />
                      <span className="text-xs font-bold text-brand-800">{formatBdt(order.totalAmount)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function AdminUsersView() {
  const { profile } = useAuth();
  const { success, error: toastError } = useToast();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [sellerStatus, setSellerStatus] = useState('');
  const [page, setPage] = useState(1);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (search) query.set('search', search);
  if (role) query.set('role', role);
  if (sellerStatus) query.set('sellerStatus', sellerStatus);

  const state = useApiData<{ users: SafeUser[]; pagination: PaginationMeta }>(
    `/api/v1/admin/users?${query.toString()}`,
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<SafeUser | null>(null);
  const [banTarget, setBanTarget] = useState<SafeUser | null>(null);
  const [banReason, setBanReason] = useState('');
  const [promoteTarget, setPromoteTarget] = useState<SafeUser | null>(null);
  const [busy, setBusy] = useState(false);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  const runAction = async (
    path: string,
    body: Record<string, unknown> | undefined,
    message: string,
    clear: () => void,
  ) => {
    setBusy(true);
    try {
      await apiFetch(path, {
        method: 'PATCH',
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      success(message);
      clear();
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const users = state.data?.users ?? [];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Administration</p>
        <h1 className="mt-1 inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
          <Users className="size-6 text-brand-600" /> Users
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Search members, review their orders, manage bans and promote trusted buyers to sellers.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, email or business…"
              className="pl-9"
              aria-label="Search users"
            />
          </div>
          <Select
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
            className="sm:w-36"
          >
            <option value="">All roles</option>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Select
            value={sellerStatus}
            onChange={(event) => {
              setSellerStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by seller status"
            className="sm:w-44"
          >
            <option value="">Any seller status</option>
            {SELLER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.replaceAll('_', ' ')}
              </option>
            ))}
          </Select>
          <Button type="submit">Search</Button>
        </form>
      </Card>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading users…" />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" />}
          title="No users match these filters"
          description="Try clearing the search or choosing a different role or seller status."
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-brand-100 bg-white md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">User</th>
                  <th className="px-4 py-3 font-bold">Role</th>
                  <th className="px-4 py-3 font-bold">Seller status</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-50">
                {users.map((user) => {
                  const isSelf = profile?.id === user.id;
                  return (
                    <tr key={user.id} className="align-top transition hover:bg-brand-50/40">
                      <td className="px-4 py-3">
                        <p className="font-bold text-brand-950">{user.name || 'Unnamed member'}</p>
                        <p className="text-xs text-slate-500">{user.email}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">{user.id}</p>
                      </td>
                      <td className="px-4 py-3">
                        <RoleBadge role={user.role} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={user.sellerStatus} />
                      </td>
                      <td className="px-4 py-3">
                        {user.isBanned ? (
                          <Badge tone="rose">Banned</Badge>
                        ) : (
                          <Badge tone="green">Active</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => setDetailId(user.id)}>
                            <Eye className="size-3.5" /> View
                          </Button>
                          {!isSelf && user.role !== 'ADMIN' && !user.isBanned && (
                            <Button variant="outline" size="sm" onClick={() => setVerifyTarget(user)}>
                              <ShieldCheck className="size-3.5" /> {user.isVerified ? 'Revoke verification' : 'Verify account'}
                            </Button>
                          )}
                          {!isSelf && user.role !== 'ADMIN' ? (
                            user.role !== 'SELLER' && user.sellerStatus !== 'APPROVED' && !user.isBanned ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPromoteTarget(user)}
                              >
                                <Store className="size-3.5" /> Make seller
                              </Button>
                            ) : null
                          ) : null}
                          {!isSelf && !user.isBanned ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:bg-rose-50"
                              onClick={() => {
                                setBanTarget(user);
                                setBanReason('');
                              }}
                            >
                              <Ban className="size-3.5" /> Ban
                            </Button>
                          ) : null}
                          {!isSelf && user.isBanned ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void runAction(
                                  `/api/v1/admin/users/${user.id}/unban`,
                                  undefined,
                                  `${user.name || user.email} has been unbanned.`,
                                  () => undefined,
                                )
                              }
                            >
                              <UserCheck className="size-3.5" /> Unban
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {users.map((user) => {
              const isSelf = profile?.id === user.id;
              return (
                <Card key={user.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-brand-950">{user.name || 'Unnamed member'}</p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                    </div>
                    {user.isBanned ? <Badge tone="rose">Banned</Badge> : <Badge tone="green">Active</Badge>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <RoleBadge role={user.role} />
                    <StatusBadge status={user.sellerStatus} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setDetailId(user.id)}>
                      <Eye className="size-3.5" /> View
                    </Button>
                    {!isSelf && user.role !== 'ADMIN' && !user.isBanned && (
                      <Button variant="outline" size="sm" onClick={() => setVerifyTarget(user)}>
                        <ShieldCheck className="size-3.5" /> {user.isVerified ? 'Revoke verification' : 'Verify account'}
                      </Button>
                    )}
                    {!isSelf && user.role !== 'SELLER'  && user.sellerStatus !== 'APPROVED' && !user.isBanned ? (
                      <Button variant="outline" size="sm" onClick={() => setPromoteTarget(user)}>
                        <Store className="size-3.5" /> Make seller
                      </Button>
                    ) : null}
                    {!isSelf && !user.isBanned ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => {
                          setBanTarget(user);
                          setBanReason('');
                        }}
                      >
                        <Ban className="size-3.5" /> Ban
                      </Button>
                    ) : null}
                    {!isSelf && user.isBanned ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            `/api/v1/admin/users/${user.id}/unban`,
                            undefined,
                            `${user.name || user.email} has been unbanned.`,
                            () => undefined,
                          )
                        }
                      >
                        <UserCheck className="size-3.5" /> Unban
                      </Button>
                    ) : null}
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

      <Modal open={Boolean(verifyTarget)} onClose={() => setVerifyTarget(null)}
        title={verifyTarget?.isVerified ? 'Revoke verification?' : 'Verify this account?'}
        footer={<>
          <Button variant="ghost" disabled={busy} onClick={() => setVerifyTarget(null)}>Cancel</Button>
          <Button loading={busy} onClick={() => {
            if (!verifyTarget) return;
            const action = verifyTarget.isVerified ? 'revoke-verification' : 'verify';
            void runAction(`/api/v1/admin/users/${verifyTarget.id}/${action}`, undefined,
              'Account verification updated.', () => setVerifyTarget(null));
          }}>Confirm</Button>
        </>}>
        <p className="text-sm text-slate-600">Confirm the account review for {verifyTarget?.email}. This action is recorded in the audit log.</p>
      </Modal>

      <UserDetailModal userId={detailId} onClose={() => setDetailId(null)} />

      <Modal
        open={Boolean(banTarget)}
        onClose={() => setBanTarget(null)}
        title="Ban this user?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBanTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => {
                if (!banTarget) return;
                void runAction(
                  `/api/v1/admin/users/${banTarget.id}/ban`,
                  banReason.trim() ? { reason: banReason.trim() } : {},
                  `${banTarget.name || banTarget.email} has been banned.`,
                  () => setBanTarget(null),
                );
              }}
            >
              <Ban className="size-4" /> Ban user
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          Banned users cannot sign in to protected actions or use the marketplace. You can unban them
          at any time.
        </p>
        {banTarget ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {banTarget.name || 'Unnamed member'} · {banTarget.email}
          </p>
        ) : null}
        <label htmlFor="ban-reason" className="mt-4 mb-1.5 block text-sm font-medium text-brand-900">
          Reason (optional)
        </label>
        <Textarea
          id="ban-reason"
          value={banReason}
          onChange={(event) => setBanReason(event.target.value)}
          placeholder="Internal note for the audit log"
          rows={3}
          maxLength={500}
        />
      </Modal>

      <Modal
        open={Boolean(promoteTarget)}
        onClose={() => setPromoteTarget(null)}
        title="Promote to verified seller?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPromoteTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={() => {
                if (!promoteTarget) return;
                void runAction(
                  `/api/v1/admin/users/${promoteTarget.id}/promote-to-seller`,
                  undefined,
                  `${promoteTarget.name || promoteTarget.email} is now an approved seller.`,
                  () => setPromoteTarget(null),
                );
              }}
            >
              <ShieldCheck className="size-4" /> Promote to seller
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-slate-600">
          This immediately upgrades the account to an approved seller so they can publish listings
          without a separate application. A notification and audit entry are created.
        </p>
        {promoteTarget ? (
          <p className="mt-2 text-sm font-semibold text-brand-950">
            {promoteTarget.name || 'Unnamed member'} · {promoteTarget.email}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
