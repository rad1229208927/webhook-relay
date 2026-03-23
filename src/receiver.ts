import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { WebhookRequest } from './types';
import { logger } from './logger';
import { forwarder } from './forwarder';
import { Filter } from './filter';

export interface RelayConfig {
  id: string;
  name: string;
  path: string;
  targets: Array<{
    url: string;
    method?: string;
    headers?: Record<string, string>;
    transform?: string;
  }>;
  filters?: Array<{
    field: string;
    operator: 'equals' | 'contains' | 'regex' | 'exists';
    value: string;
  }>;
  retryCount?: number;
  retryDelay?: number;
}

export class Receiver {
  private relays: Map<string, RelayConfig> = new Map();

  addRelay(config: RelayConfig): void {
    this.relays.set(config.id, config);
    console.log(`Relay added: ${config.name} (${config.path})`);
  }

  removeRelay(relayId: string): boolean {
    return this.relays.delete(relayId);
  }

  getRelay(relayId: string): RelayConfig | undefined {
    return this.relays.get(relayId);
  }

  getAllRelays(): RelayConfig[] {
    return Array.from(this.relays.values());
  }

  createHandler(relayId: string) {
    return async (req: Request, res: Response, next: NextFunction) => {
      const relay = this.relays.get(relayId);
      
      if (!relay) {
        return res.status(404).json({ error: 'Relay not found' });
      }

      try {
        const webhookRequest = this.parseRequest(req, relay.path);
        
        const filter = new Filter(relay.filters || []);
        if (!filter.shouldForward(webhookRequest)) {
          console.log(`Request filtered out for relay: ${relay.name}`);
          return res.status(200).json({ 
            status: 'filtered', 
            message: 'Request did not match filter criteria' 
          });
        }

        const logEntry = await logger.createLog(relayId, webhookRequest);

        const responses = await forwarder.forward(
          webhookRequest,
          relay.targets,
          relay.retryCount,
          relay.retryDelay
        );

        await Promise.all(
          responses.map(response => logger.addResponse(logEntry.id, response))
        );

        const allSuccess = responses.every(r => r.statusCode >= 200 && r.statusCode < 300);
        
        res.status(allSuccess ? 200 : 207).json({
          status: allSuccess ? 'success' : 'partial',
          logId: logEntry.id,
          responses: responses.map((r, i) => ({
            target: relay.targets[i].url,
            statusCode: r.statusCode,
            duration: r.duration,
          })),
        });
      } catch (error) {
        console.error('Error processing webhook:', error);
        res.status(500).json({ error: 'Internal server error' });
      }
    };
  }

  private parseRequest(req: Request, path: string): WebhookRequest {
    return {
      id: uuidv4(),
      timestamp: Date.now(),
      method: req.method,
      url: `${req.protocol}://${req.get('host')}${req.originalUrl}`,
      headers: req.headers as Record<string, string>,
      body: req.body,
      query: req.query as Record<string, string>,
      path,
    };
  }
}

export const receiver = new Receiver();
