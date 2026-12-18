import { checkDatabaseReachability, getDatabaseState, type DatabaseState } from '../config/database.js';
import { isShuttingDown } from '../config/runtime.js';

export interface ReadinessStatus {
  status: 'ready' | 'unavailable';
  database: DatabaseState;
  timestamp: string;
}
export class ReadinessService {
  public async getStatus(): Promise<ReadinessStatus> {
    const state = getDatabaseState();
    const reachable = await checkDatabaseReachability();
    const ready = state === 'connected' && reachable && !isShuttingDown();

    return {
      status: ready ? 'ready' : 'unavailable',
      database: reachable ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}

export const readinessService = new ReadinessService();
