import type { Request, Response } from 'express';

import { readinessService, type ReadinessService } from '../services/readiness.service.js';

/** Maps readiness state to HTTP 200 (ready) or 503 (not ready). */
export class ReadinessController {
  constructor(private readonly service: ReadinessService) {}

  public getReadiness = async (_req: Request, res: Response): Promise<void> => {
    try {
      const status = await this.service.getStatus();
      res.status(status.status === 'ready' ? 200 : 503).json(status);
    } catch {
      // Never let an unexpected readiness failure crash the HTTP process.
      res.status(503).json({
        status: 'unavailable',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  };
}

export const readinessController = new ReadinessController(readinessService);
