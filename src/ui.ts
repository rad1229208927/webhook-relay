import { Router } from 'express';
import { logger } from './logger';
import { receiver } from './receiver';

export function createUIRouter(): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.send(getDashboardHTML());
  });

  router.get('/api/logs', (req, res) => {
    const relayId = req.query.relayId as string | undefined;
    const limit = parseInt(req.query.limit as string) || 100;
    const logs = logger.getLogs(relayId, limit);
    res.json(logs);
  });

  router.get('/api/logs/:logId', (req, res) => {
    const log = logger.getLog(req.params.logId);
    if (!log) {
      return res.status(404).json({ error: 'Log not found' });
    }
    res.json(log);
  });

  router.delete('/api/logs/:logId', (req, res) => {
    const deleted = logger.deleteLog(req.params.logId);
    res.json({ deleted });
  });

  router.delete('/api/logs', (req, res) => {
    const relayId = req.query.relayId as string | undefined;
    logger.clearLogs(relayId);
    res.json({ success: true });
  });

  router.get('/api/relays', (req, res) => {
    const relays = receiver.getAllRelays();
    res.json(relays);
  });

  router.get('/api/stats', async (req, res) => {
    const stats = await logger.getStats();
    res.json(stats);
  });

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: Date.now() });
  });

  return router;
}

function getDashboardHTML(): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Webhook Relay Dashboard</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f5f5f5;
      padding: 20px;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    h1 { color: #333; margin-bottom: 20px; }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }
    .stat-card {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .stat-card h3 { color: #666; font-size: 14px; margin-bottom: 10px; }
    .stat-card .value { font-size: 32px; font-weight: bold; color: #333; }
    .logs-table {
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 12px 20px; text-align: left; border-bottom: 1px solid #eee; }
    th { background: #f8f9fa; font-weight: 600; color: #666; }
    tr:hover { background: #f8f9fa; }
    .status { padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600; }
    .status-success { background: #d4edda; color: #155724; }
    .status-partial { background: #fff3cd; color: #856404; }
    .status-failed { background: #f8d7da; color: #721c24; }
    .status-pending { background: #e2e3e5; color: #383d41; }
    .timestamp { color: #666; font-size: 13px; }
    .method { font-weight: 600; color: #0066cc; }
    .btn {
      padding: 8px 16px;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 13px;
    }
    .btn-danger { background: #dc3545; color: white; }
    .btn-danger:hover { background: #c82333; }
    .refresh-btn {
      float: right;
      background: #007bff;
      color: white;
    }
    .refresh-btn:hover { background: #0056b3; }
    .log-detail {
      background: #f8f9fa;
      padding: 15px;
      border-radius: 4px;
      margin-top: 10px;
      font-family: monospace;
      font-size: 12px;
      max-height: 300px;
      overflow-y: auto;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🔗 Webhook Relay Dashboard</h1>
    <button class="btn refresh-btn" onclick="loadData()">↻ Refresh</button>
    
    <div class="stats">
      <div class="stat-card">
        <h3>Total Requests</h3>
        <div class="value" id="total-requests">-</div>
      </div>
      <div class="stat-card">
        <h3>Successful</h3>
        <div class="value" id="success-requests" style="color: #28a745;">-</div>
      </div>
      <div class="stat-card">
        <h3>Failed</h3>
        <div class="value" id="failed-requests" style="color: #dc3545;">-</div>
      </div>
      <div class="stat-card">
        <h3>Active Relays</h3>
        <div class="value" id="active-relays">-</div>
      </div>
    </div>

    <div class="logs-table">
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Method</th>
            <th>Path</th>
            <th>Status</th>
            <th>Targets</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="logs-body">
          <tr><td colspan="6" style="text-align:center;">Loading...</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <script>
    async function loadData() {
      const [statsRes, logsRes, relaysRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/logs?limit=50'),
        fetch('/api/relays')
      ]);

      const stats = await statsRes.json();
      const logs = await logsRes.json();
      const relays = await relaysRes.json();

      document.getElementById('total-requests').textContent = stats.total;
      document.getElementById('success-requests').textContent = stats.byStatus.success || 0;
      document.getElementById('failed-requests').textContent = (stats.byStatus.failed || 0) + (stats.byStatus.partial || 0);
      document.getElementById('active-relays').textContent = relays.length;

      const tbody = document.getElementById('logs-body');
      if (logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No logs yet</td></tr>';
        return;
      }

      tbody.innerHTML = logs.map(log => {
        const date = new Date(log.createdAt);
        const time = date.toLocaleString();
        const statusClass = 'status-' + log.status;
        const method = log.request.method;
        const path = log.request.path;
        const targetCount = log.responses.length;

        return \`
          <tr>
            <td class="timestamp">\${time}</td>
            <td class="method">\${method}</td>
            <td>\${path}</td>
            <td><span class="status \${statusClass}">\${log.status.toUpperCase()}</span></td>
            <td>\${targetCount}</td>
            <td>
              <button class="btn btn-danger" onclick="deleteLog('\${log.id}')">Delete</button>
            </td>
          </tr>
        \`;
      }).join('');
    }

    async function deleteLog(logId) {
      if (!confirm('Delete this log?')) return;
      await fetch('/api/logs/' + logId, { method: 'DELETE' });
      loadData();
    }

    loadData();
    setInterval(loadData, 30000);
  </script>
</body>
</html>
  `;
}
