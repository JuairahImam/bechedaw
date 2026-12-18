import type { Request, Response } from 'express';

import { healthService, type HealthService } from '../services/health.service.js';

/** Translates HTTP requests/responses to and from the health service. */
export class HealthController {
  constructor(private readonly service: HealthService) {}

  public getHealth = (_req: Request, res: Response): void => {
    res.status(200).json(this.service.getStatus());
  };
}

export const healthController = new HealthController(healthService);
