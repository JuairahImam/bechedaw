import type { ClientSession } from 'mongoose';

import { AuditLogModel, type AuditTargetType } from '../models/audit-log.model.js';

export interface AuditInput {
  actorId: string;
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  note?: string;
}

/** Append-only record of privileged actions. Never contains secrets. */
export const recordAudit = async (input: AuditInput, session?: ClientSession): Promise<void> => {
  await AuditLogModel.create([{ ...input }], { session });
};
