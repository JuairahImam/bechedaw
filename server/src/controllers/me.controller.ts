import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import { currentUserId } from '../lib/current-user.js';
import { forbidden, unauthorized } from '../lib/http-error.js';
import { getProfileById, updateProfile } from '../services/user.service.js';
import { parseProfileUpdate, type ProfileUpdateInput } from '../validation/profile.schemas.js';

const assertBusinessFieldsAllowed = (input: ProfileUpdateInput, req: Request): void => {
  const user = req.currentUser;
  if (!user) throw unauthorized();

  const hasBusinessFields =
    input.businessName !== undefined || input.businessDescription !== undefined;
  const isSellerContext = user.role === 'SELLER' || user.sellerStatus === 'PENDING';

  if (hasBusinessFields && !isSellerContext) {
    throw forbidden(
      'Business fields are restricted to sellers and seller applicants',
      'BUSINESS_FIELDS_RESTRICTED',
    );
  }
};

export const getMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const profile = await getProfileById(currentUserId(req));
  res.status(200).json({ success: true, data: { profile } });
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const input = parseProfileUpdate(req.body ?? {});
  assertBusinessFieldsAllowed(input, req);

  const profile = await updateProfile(currentUserId(req), input);
  res.status(200).json({ success: true, data: { profile } });
});
