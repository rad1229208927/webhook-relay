import { v4 as uuidv4 } from 'uuid';
import { LogEntry, WebhookRequest, WebhookResponse } from './types';

export class Logger {
  private logs: Map<string, LogEntry> = new Map();
  private maxLogs: number;
  private redisClient?: any;

  constructor(maxLogs: number = 1000, redisUrl?: string) {
    this.maxLogs = maxLogs;
    
    if (redisUrl) {
      this.initRedis(redisUrl);
    }
  }

  private async initRedis(redisUrl: string) {
    try {
      const Redis = (await import('ioredis')).default;
      this.redisClient = new Redis(redisUrl);
      console.log('Redis connected successfully');
    } catch (error) {
      console.warn('Redis connection failed, using in-memory storage only:', error);
    }
  }

  async createLog(relayId: string, request: WebhookRequest): Promise<LogEntry> {
    const entry: LogEntry = {
      id: uuidv4(),
      relayId,
      request,
      responses: [],
      status: 'pending',
      createdAt: Date.now(),
    };

    this.logs.set(entry.id, entry);
    
    if (this.redisClient) {
      try {
        await this.redisClient.set(`log:${entry.id}`, JSON.stringify(entry), 'EX', 3600);
      } catch (error) {
        console.warn('Failed to save to Redis:', error);
      }
    }

    this.enforceMaxLogs();
    return entry;
  }

  async addResponse(logId: string, response: WebhookResponse): Promise<void> {
    const entry = this.logs.get(logId);
    if (!entry) return;

    entry.responses.push(response);
    entry.status = this.calculateStatus(entry.responses);

    this.logs.set(logId, entry);

    if (this.redisClient) {
      try {
        await this.redisClient.set(`log:${logId}`, JSON.stringify(entry), 'EX', 3600);
      } catch (error) {
        console.warn('Failed to update Redis:', error);
      }
    }
  }

  private calculateStatus(responses: WebhookResponse[]): 'success' | 'partial' | 'failed' {
    if (responses.length === 0) return 'pending';
    
    const all2xx = responses.every(r => r.statusCode >= 200 && r.statusCode < 300);
    const any2xx = responses.some(r => r.statusCode >= 200 && r.statusCode < 300);

    if (all2xx) return 'success';
    if (any2xx) return 'partial';
    return 'failed';
  }

  getLog(logId: string): LogEntry | undefined {
    return this.logs.get(logId);
  }

  getLogs(relayId?: string, limit: number = 100): LogEntry[] {
    let entries = Array.from(this.logs.values());

    if (relayId) {
      entries = entries.filter(e => e.relayId === relayId);
    }

    entries.sort((a, b) => b.createdAt - a.createdAt);
    return entries.slice(0, limit);
  }

  deleteLog(logId: string): boolean {
    return this.logs.delete(logId);
  }

  clearLogs(relayId?: string): void {
    if (relayId) {
      const keysToDelete = Array.from(this.logs.keys()).filter(
        key => this.logs.get(key)?.relayId === relayId
      );
      keysToDelete.forEach(key => this.logs.delete(key));
    } else {
      this.logs.clear();
    }
  }

  private enforceMaxLogs(): void {
    if (this.logs.size <= this.maxLogs) return;

    const entries = Array.from(this.logs.values()).sort((a, b) => a.createdAt - b.createdAt);
    const toDelete = entries.slice(0, this.logs.size - this.maxLogs);
    
    toDelete.forEach(entry => {
      this.logs.delete(entry.id);
    });
  }

  async getStats(): Promise<{ total: number; byStatus: Record<string, number> }> {
    const entries = Array.from(this.logs.values());
    const byStatus: Record<string, number> = {};

    entries.forEach(entry => {
      byStatus[entry.status] = (byStatus[entry.status] || 0) + 1;
    });

    return {
      total: entries.length,
      byStatus,
    };
  }
}

export const logger = new Logger();
