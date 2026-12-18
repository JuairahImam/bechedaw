import { env } from '../config/env.js';

export interface HealthStatus {
  status: 'ok';
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}
export class HealthService {
  constructor(private readonly serviceName: string) {}

  public getStatus(): HealthStatus {
    return {
      status: 'ok',
      service: this.serviceName,
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}

export const healthService = new HealthService('bechedaw-server');
