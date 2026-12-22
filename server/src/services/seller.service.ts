import type { ClientSession } from 'mongoose';

import { conflict, forbidden, notFound } from '../lib/http-error.js';
import { withTransaction } from '../lib/transaction.js';
import {
  SellerApplicationModel,
  type SellerApplicationDocument,
} from '../models/seller-application.model.js';
import type { SellerStatus } from '../types/domain.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';
import { getUserById, updateUser, type UserPatch } from './user.service.js';

export interface SellerApplicationInput {
  statement?: string;
  businessName?: string;
  businessDescription?: string;
  nidOrDocument?: string;
}

/** Safe projection for the applicant — never contains documents or reviewer data. */
export interface ApplicationView {
  id: string;
  userId: string;
  status: SellerStatus;
  statement?: string;
  businessName?: string;
  businessDescription?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Admin-only projection adds sensitive document references and decision metadata. */
export interface AdminApplicationView extends ApplicationView {
  nidOrDocument?: string;
  decidedAt?: Date;
  decidedBy?: string;
  decisionNote?: string;
  suspendedAt?: Date;
  suspendedBy?: string;
  restoredAt?: Date;
  restoredBy?: string;
}

type ApplicationDoc = Partial<SellerApplicationDocument> & { _id: unknown };

const toView = (doc: ApplicationDoc): ApplicationView => ({
  id: String(doc._id),
  userId: doc.userId ?? '',
  status: doc.status ?? 'PENDING',
  ...(doc.statement ? { statement: doc.statement } : {}),
  ...(doc.businessName ? { businessName: doc.businessName } : {}),
  ...(doc.businessDescription ? { businessDescription: doc.businessDescription } : {}),
  createdAt: doc.createdAt ?? new Date(0),
  updatedAt: doc.updatedAt ?? new Date(0),
});

const toAdminView = (doc: ApplicationDoc): AdminApplicationView => ({
  ...toView(doc),
  ...(doc.nidOrDocument ? { nidOrDocument: doc.nidOrDocument } : {}),
  ...(doc.decidedAt ? { decidedAt: doc.decidedAt } : {}),
  ...(doc.decidedBy ? { decidedBy: doc.decidedBy } : {}),
  ...(doc.decisionNote ? { decisionNote: doc.decisionNote } : {}),
  ...(doc.suspendedAt ? { suspendedAt: doc.suspendedAt } : {}),
  ...(doc.suspendedBy ? { suspendedBy: doc.suspendedBy } : {}),
  ...(doc.restoredAt ? { restoredAt: doc.restoredAt } : {}),
  ...(doc.restoredBy ? { restoredBy: doc.restoredBy } : {}),
});

const findApplication = async (id: string, session?: ClientSession): Promise<ApplicationView> => {
  const doc = await SellerApplicationModel.findOne({ _id: id }, null, { session }).lean().exec();
  if (!doc) throw notFound('Seller application not found');
  return toView(doc as ApplicationDoc);
};

const findApplicationForAdmin = async (
  id: string,
  session?: ClientSession,
): Promise<AdminApplicationView> => {
  const doc = await SellerApplicationModel.findOne({ _id: id }, null, { session }).lean().exec();
  if (!doc) throw notFound('Seller application not found');
  return toAdminView(doc as ApplicationDoc);
};

export const applyForSeller = async (
  userId: string,
  input: SellerApplicationInput = {},
): Promise<ApplicationView> =>
  withTransaction(async (session) => {
    const user = await getUserById(userId, session);

    if (user.isBanned) throw forbidden('Banned users cannot apply', 'USER_BANNED');
    if (user.sellerStatus === 'APPROVED') {
      throw conflict('Already an approved seller', 'ALREADY_APPROVED');
    }

    const pending = await SellerApplicationModel.findOne(
      { userId, status: 'PENDING' },
      null,
      { session },
    )
      .lean()
      .exec();
    if (pending || user.sellerStatus === 'PENDING') {
      throw conflict('A pending application already exists', 'DUPLICATE_APPLICATION');
    }

    const created = await SellerApplicationModel.create(
      [{ userId, status: 'PENDING', ...input }],
      { session },
    );
    await updateUser(userId, { sellerStatus: 'PENDING' }, session);

    return toView(created[0] as ApplicationDoc);
  });

export const getMyApplication = async (userId: string): Promise<ApplicationView | null> => {
  const doc = await SellerApplicationModel.findOne({ userId }).sort({ createdAt: -1 }).lean().exec();
  return doc ? toView(doc as ApplicationDoc) : null;
};

export const listApplicationsForAdmin = async (
  status?: SellerStatus,
): Promise<AdminApplicationView[]> => {
  const filter = status ? { status } : {};
  const docs = await SellerApplicationModel.find(filter).sort({ createdAt: -1 }).lean().exec();
  return docs.map((doc) => toAdminView(doc as ApplicationDoc));
};

export const getApplicationForAdmin = async (id: string): Promise<AdminApplicationView> =>
  findApplicationForAdmin(id);

export const approveApplication = async (
  id: string,
  adminId: string,
  note?: string,
): Promise<ApplicationView> =>
  withTransaction(async (session) => {
    const application = await findApplication(id, session);

    if (application.status !== 'PENDING') {
      throw conflict('Only pending applications can be approved', 'INVALID_TRANSITION');
    }
    if (application.userId === adminId) {
      throw forbidden('Cannot review your own application', 'SELF_REVIEW');
    }

    await SellerApplicationModel.updateOne(
      { _id: id },
      { $set: { status: 'APPROVED', decidedAt: new Date(), decidedBy: adminId, decisionNote: note } },
      { session },
    );
    const fullDoc = await SellerApplicationModel.findById(id, null, { session }).lean().exec();
    const userPatch: UserPatch = { role: 'SELLER', sellerStatus: 'APPROVED' };
    if (fullDoc?.businessName) userPatch.businessName = fullDoc.businessName;
    if (fullDoc?.businessDescription) userPatch.businessDescription = fullDoc.businessDescription;
    await updateUser(application.userId, userPatch, session);
    await recordAudit(
      {
        actorId: adminId,
        action: 'SELLER_APPROVED',
        targetType: 'seller_application',
        targetId: id,
        note,
      },
      session,
    );
    await createNotification(
      {
        recipientId: application.userId,
        type: 'SELLER_APPLICATION_APPROVED',
        title: 'Seller Application Approved',
        message: 'Congratulations! Your seller account is now approved. You can start creating listings.',
        link: '/dashboard/seller',
      },
      session,
    );

    return findApplication(id, session);
  });

export const rejectApplication = async (
  id: string,
  adminId: string,
  note?: string,
): Promise<ApplicationView> =>
  withTransaction(async (session) => {
    const application = await findApplication(id, session);

    if (application.status !== 'PENDING') {
      throw conflict('Only pending applications can be rejected', 'INVALID_TRANSITION');
    }
    if (application.userId === adminId) {
      throw forbidden('Cannot review your own application', 'SELF_REVIEW');
    }

    await SellerApplicationModel.updateOne(
      { _id: id },
      { $set: { status: 'REJECTED', decidedAt: new Date(), decidedBy: adminId, decisionNote: note } },
      { session },
    );
    await updateUser(application.userId, { sellerStatus: 'REJECTED' }, session);
    await recordAudit(
      {
        actorId: adminId,
        action: 'SELLER_REJECTED',
        targetType: 'seller_application',
        targetId: id,
        note,
      },
      session,
    );
    await createNotification(
      {
        recipientId: application.userId,
        type: 'SELLER_APPLICATION_REJECTED',
        title: 'Seller Application Rejected',
        message: note
          ? `Your seller application was rejected: ${note}`
          : 'Your seller application was rejected. You may apply again with updated details.',
        link: '/dashboard/user/become-seller',
      },
      session,
    );

    return findApplication(id, session);
  });

export const suspendSeller = async (
  id: string,
  adminId: string,
  note?: string,
): Promise<ApplicationView> =>
  withTransaction(async (session) => {
    const application = await findApplication(id, session);

    if (application.status !== 'APPROVED') {
      throw conflict('Only approved sellers can be suspended', 'INVALID_TRANSITION');
    }
    if (application.userId === adminId) {
      throw forbidden('Cannot suspend yourself', 'SELF_SUSPEND');
    }

    await SellerApplicationModel.updateOne(
      { _id: id },
      { $set: { status: 'SUSPENDED', suspendedAt: new Date(), suspendedBy: adminId } },
      { session },
    );
    await updateUser(application.userId, { sellerStatus: 'SUSPENDED' }, session);
    await recordAudit(
      {
        actorId: adminId,
        action: 'SELLER_SUSPENDED',
        targetType: 'seller_application',
        targetId: id,
        note,
      },
      session,
    );
    await createNotification(
      {
        recipientId: application.userId,
        type: 'SELLER_SUSPENDED',
        title: 'Seller Account Suspended',
        message: note
          ? `Your seller account has been suspended: ${note}`
          : 'Your seller account has been temporarily suspended by an administrator.',
        link: '/dashboard/seller',
      },
      session,
    );

    return findApplication(id, session);
  });

export const restoreSeller = async (id: string, adminId: string): Promise<ApplicationView> =>
  withTransaction(async (session) => {
    const application = await findApplication(id, session);

    if (application.status !== 'SUSPENDED') {
      throw conflict('Only suspended sellers can be restored', 'INVALID_TRANSITION');
    }

    await SellerApplicationModel.updateOne(
      { _id: id },
      { $set: { status: 'APPROVED', restoredAt: new Date(), restoredBy: adminId } },
      { session },
    );
    await updateUser(application.userId, { sellerStatus: 'APPROVED' }, session);
    await recordAudit(
      {
        actorId: adminId,
        action: 'SELLER_RESTORED',
        targetType: 'seller_application',
        targetId: id,
      },
      session,
    );
    await createNotification(
      {
        recipientId: application.userId,
        type: 'SELLER_RESTORED',
        title: 'Seller Account Restored',
        message: 'Your seller account has been restored. You can resume managing your listings.',
        link: '/dashboard/seller',
      },
      session,
    );

    return findApplication(id, session);
  });
