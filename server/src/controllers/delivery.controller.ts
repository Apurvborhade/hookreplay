import type { Request, Response } from 'express';
import { currentUserId } from '../middleware/requireAuth.js';
import type { ReplayInput } from '../schemas/delivery.schemas.js';
import * as deliveryService from '../services/delivery.service.js';

type IdParams = { id: string };

/** 202: the replay is queued, and its result appears in the event's deliveries. */
export async function replay(
  req: Request<IdParams, unknown, ReplayInput>,
  res: Response,
): Promise<void> {
  const delivery = await deliveryService.queueReplay(currentUserId(req), req.params.id, req.body);
  res.status(202).json({ delivery: deliveryService.toPublicDelivery(delivery) });
}

export async function listForEvent(req: Request<IdParams>, res: Response): Promise<void> {
  const deliveries = await deliveryService.listDeliveries(currentUserId(req), req.params.id);
  res.json({ items: deliveries.map(deliveryService.toPublicDelivery) });
}

export async function get(req: Request<IdParams>, res: Response): Promise<void> {
  const delivery = await deliveryService.getDelivery(currentUserId(req), req.params.id);
  res.json({ delivery: deliveryService.toPublicDelivery(delivery) });
}
