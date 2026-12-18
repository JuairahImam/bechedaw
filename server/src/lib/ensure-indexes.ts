import { AuditLogModel } from '../models/audit-log.model.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import { UserModel } from '../models/user.model.js';

/** Creates the declared indexes at startup (safe to call on every boot). */
export const ensureIndexes = async (): Promise<void> => {
  await Promise.all([UserModel.init(), SellerApplicationModel.init(), AuditLogModel.init()]);
};
