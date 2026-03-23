import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { receiver } from './receiver';
import { createUIRouter } from './ui';
import { logger } from './logger';

const app: Express = express();
const PORT = process.env.PORT || 3000;
const REDIS_URL = process.env.REDIS_URL;

if (REDIS_URL) {
  console.log('Initializing with Redis:', REDIS_URL);
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use(createUIRouter());

app.all('/relay/:relayId', (req, res, next) => {
  const handler = receiver.createHandler(req.params.relayId);
  handler(req, res, next);
});

app.all('/webhook/:relayId', (req, res, next) => {
  const handler = receiver.createHandler(req.params.relayId);
  handler(req, res, next);
});

app.post('/api/relays', (req, res) => {
  const config = req.body;
  
  if (!config.id || !config.path || !config.targets) {
    return res.status(400).json({ 
      error: 'Missing required fields: id, path, targets' 
    });
  }

  receiver.addRelay({
    ...config,
    createdAt: Date.now(),
  });

  res.json({ success: true, relay: receiver.getRelay(config.id) });
});

app.delete('/api/relays/:relayId', (req, res) => {
  const deleted = receiver.removeRelay(req.params.relayId);
  res.json({ deleted });
});

app.get('/api/relay/:relayId/logs', (req, res) => {
  const limit = parseInt(req.query.limit as string) || 100;
  const logs = logger.getLogs(req.params.relayId, limit);
  res.json(logs);
});

app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🔗 Webhook Relay server running on port ${PORT}`);
  console.log(`📊 Dashboard: http://localhost:${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}/health`);
  console.log(`\nExample webhook URL:`);
  console.log(`   POST http://localhost:${PORT}/relay/my-relay`);
});

export default app;
