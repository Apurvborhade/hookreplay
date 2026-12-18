import * as healthService from '../services/health.service.js';

export async function getHealth(_req, res) {
  const health = await healthService.getHealth();
  // 503 lets load balancers and uptime checks see that the database is down.
  res.status(health.db === 'up' ? 200 : 503).json(health);
}
